import {
  ACTION_LABELS,
  FAULT_TYPE_INFO,
  formatTime12h,
  makerspaceTime,
  RECHECK_MINUTES,
  type AdminRecommendationsQuery,
  type DecideRecommendationInput,
  type Evaluation,
  type FaultType,
  type RecommendationAction,
  type RecommendationStatus,
  type RecommendationView,
  type RepairEstimatesInput,
  type Severity,
  type TicketPriority,
} from "@makershub/shared";
import mongoose, { Types, type QueryFilter } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, notFound, validationFailed } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { BookingModel } from "../bookings/booking.model.js";
import { cancelBooking, moveBooking } from "../bookings/booking.service.js";
import { EventModel } from "../events/event.model.js";
import { moveEventToRoom } from "../events/event.service.js";
import { enqueueJob, registerJobHandler } from "../jobs/job.service.js";
import * as notifications from "../notifications/notification.service.js";
import { TicketModel, type TicketDocument } from "../tickets/ticket.model.js";
import type { UserDocument } from "../users/user.model.js";
import { workingHoursBetween } from "./engine/clock.js";
import { decide as scoreActions } from "./engine/decide.js";
import { readiness, remainingQuantile } from "./engine/distribution.js";
import { explain } from "./engine/explain.js";
import { createPredictor, setTypicalHours, type Predictor } from "./predictor.js";
import { RecommendationModel, type Recommendation, type RecommendationDocument } from "./recommendation.model.js";
import type { RepairModelFeatures } from "./repair-model.js";
import { featuresAt } from "./repair-history.js";
import { findCandidates, subjectsAtRisk, type Subject } from "./subjects.js";

// The recommendation workflow around the engine: evaluate every booking a fault puts at risk, keep the result, tell
// the admin when a decision is needed, carry out the admin's decision, and record what actually happened.

const HOUR = 3_600_000;
const MINUTE = 60_000;
// Open recommendations older than this are refreshed when someone looks at them.
const STALE_MS = 10 * MINUTE;
const OPEN: RecommendationStatus[] = ["needs_decision", "monitoring"];
const EXECUTED: RecommendationAction[] = ["move", "reschedule"];

const timeOf = (d: Date) => formatTime12h(makerspaceTime(d));
const faultLabel = (type: string) => FAULT_TYPE_INFO[type as FaultType]?.label ?? type;

// --- Evaluating -------------------------------------------------------------------------------------------------------

async function evaluate(
  ticket: TicketDocument,
  subject: Subject,
  predictor: Predictor,
  features: RepairModelFeatures,
  at: Date,
): Promise<Evaluation> {
  const type = (ticket.faultType ?? "OTHER") as FaultType;
  const severity = (ticket.severity ?? "major") as Severity;
  const resolved = ticket.status === "resolved";
  const settings = predictor.settings;
  const elapsed = workingHoursBetween(ticket.createdAt, at, settings);
  const left = workingHoursBetween(at, subject.startsAt, settings);
  const prediction = predictor.predict(type, features);
  const p = resolved ? 1 : readiness(prediction.dist, left, elapsed).probability;
  const search = await findCandidates(subject, ticket.item!.id!);
  const decision = scoreActions({
    probabilityReady: p,
    resolved,
    hoursUntilStart: (subject.startsAt.getTime() - at.getTime()) / HOUR,
    importance: subject.importance,
    attendees: subject.attendees,
    needs: subject.needs,
    fault: { type, severity },
    faultFloor: search.faultFloor,
    candidates: search.candidates,
    rejected: search.rejected,
  });
  const median = remainingQuantile(prediction.dist, 0.5, elapsed);
  return {
    evaluatedAt: at.toISOString(),
    probabilityReady: p,
    workingHoursLeft: left,
    workingHoursElapsed: elapsed,
    hoursUntilStart: (subject.startsAt.getTime() - at.getTime()) / HOUR,
    estimate: {
      median,
      low: remainingQuantile(prediction.dist, 0.1, elapsed),
      high: remainingQuantile(prediction.dist, 0.9, elapsed),
    },
    predictor: { tier: prediction.tier, basis: prediction.basis, version: prediction.version },
    actions: decision.actions,
    notPossible: decision.notPossible,
    rejected: search.rejected,
    breakEven: decision.breakEven,
    recommended: decision.recommended,
    recommendedTargetId: decision.recommendedTargetId,
    explanation: explain({
      faultType: type,
      itemName: ticket.item!.name,
      subjectTitle: subject.kind === "event" ? "event" : subject.isRoom ? "booking" : "booking",
      startsAt: subject.startsAt,
      probabilityReady: p,
      workingHoursLeft: left,
      typicalRemaining: median,
      resolved,
      recommended: decision.recommended,
      top: decision.actions[0]!,
      runnerUp: decision.actions[1] ?? null,
      breakEven: decision.breakEven,
      noRoom: search.candidates.length === 0,
    }),
  };
}

const subjectSnapshot = (s: Subject) => ({
  kind: s.kind,
  id: s.id,
  title: s.title,
  itemId: s.itemId,
  itemName: s.itemName,
  isRoom: s.isRoom,
  startsAt: s.startsAt,
  endsAt: s.endsAt,
  purpose: s.purpose,
  attendees: s.attendees,
  importance: s.importance,
  ownerName: s.ownerName,
  ownerUserId: s.ownerUserId,
  reference: s.reference,
});

const targetNameOf = (e: Evaluation) =>
  e.recommendedTargetId ? (e.actions.find((a) => a.target?.id === e.recommendedTargetId)?.target?.name ?? null) : null;

// Whether the admin has to act. Only when the engine says to change something (move or reschedule): "wait" and
// "go ahead" both keep the booking as planned (they differ only in what to do if the repair isn't done in time), so
// they need no click; the booking is watched and the admin is told if the advice turns into a change. After the admin
// chose to keep it (wait or go ahead), a new suggestion to change it asks for a decision again.
const CHANGES: RecommendationAction[] = ["move", "reschedule"];
function nextStatus(rec: Pick<Recommendation, "decision">, e: Evaluation) {
  const decision = rec.decision;
  const suggestsChange = CHANGES.includes(e.recommended);
  if (decision && !EXECUTED.includes(decision.action as RecommendationAction)) {
    const changed = suggestsChange && e.recommended !== decision.action;
    return { status: (changed ? "needs_decision" : "monitoring") as RecommendationStatus, adviceChanged: changed };
  }
  return { status: (suggestsChange ? "needs_decision" : "monitoring") as RecommendationStatus, adviceChanged: false };
}

async function saveEvaluation(ticket: TicketDocument, subject: Subject, e: Evaluation) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      let rec = await RecommendationModel.findOne({
        ticketId: ticket._id,
        "subject.kind": subject.kind,
        "subject.id": subject.id,
      });
      const before = rec?.status ?? null;
      const brief = {
        at: new Date(e.evaluatedAt),
        probabilityReady: e.probabilityReady,
        recommended: e.recommended,
        targetName: targetNameOf(e),
      };
      if (!rec) {
        rec = new RecommendationModel({
          ticketId: ticket._id,
          ticketReference: ticket.reference,
          ticketTitle: ticket.title,
          faultType: ticket.faultType ?? "OTHER",
          severity: ticket.severity ?? "major",
          subject: subjectSnapshot(subject),
          latest: e,
          history: [brief],
        });
      } else {
        // Back at risk after being closed (e.g. the ticket was reopened): an executed decision no longer applies.
        if (rec.status === "closed" && rec.decision && EXECUTED.includes(rec.decision.action as RecommendationAction)) {
          rec.decision = null;
        }
        const previous = rec.latest as Evaluation;
        if (previous.recommended !== e.recommended || previous.recommendedTargetId !== e.recommendedTargetId) {
          rec.history.push(brief);
          if (rec.history.length > 50) rec.history.splice(0, rec.history.length - 50);
        }
        rec.set({
          ticketReference: ticket.reference,
          ticketTitle: ticket.title,
          faultType: ticket.faultType ?? "OTHER",
          severity: ticket.severity ?? "major",
          subject: subjectSnapshot(subject),
          latest: e,
          closedReason: "",
          closedAt: null,
        });
      }
      const { status, adviceChanged } = nextStatus(rec, e);
      rec.status = status;
      rec.adviceChanged = adviceChanged;
      rec.nextCheckAt = new Date(
        Math.min(Date.parse(e.evaluatedAt) + RECHECK_MINUTES * MINUTE, subject.startsAt.getTime() + MINUTE),
      );
      rec.markModified("latest");
      await rec.save();
      if (status === "needs_decision" && before !== "needs_decision") await notifyDecisionNeeded(rec, adviceChanged);
      await enqueueJob(
        "recommendation_recheck",
        `recommendation:${rec._id}`,
        { recommendationId: String(rec._id) },
        rec.nextCheckAt,
      );
      return rec;
    } catch (error) {
      const retry = error instanceof mongoose.Error.VersionError || (error as { code?: number }).code === 11000;
      if (!retry || attempt === 3) throw error;
    }
  }
  throw new Error("unreachable");
}

async function notifyDecisionNeeded(rec: RecommendationDocument, adviceChanged: boolean) {
  const e = rec.latest as Evaluation;
  const target = targetNameOf(e);
  await notifications.notifyAdmins({
    type: "recommendation",
    title: `${adviceChanged ? "Advice changed" : "Decision needed"}: ${rec.subject.title} at ${timeOf(rec.subject.startsAt)}`,
    body: `${rec.ticketReference} · ${faultLabel(rec.faultType)} fault in ${rec.subject.itemName}. Suggested: ${ACTION_LABELS[e.recommended]}${target ? ` to ${target}` : ""}.`,
    link: `/admin/tickets/${rec.ticketId}`,
  });
}

async function closeRec(rec: RecommendationDocument, reason: string) {
  if (rec.status === "closed") return;
  rec.status = "closed";
  rec.closedReason = reason;
  rec.closedAt = now();
  rec.adviceChanged = false;
  await rec.save();
}

// Why a recommendation's booking or event is no longer at risk.
async function noLongerAtRiskReason(rec: RecommendationDocument, at: Date): Promise<string> {
  if (rec.subject.startsAt <= at) return "The booking has started.";
  if (rec.subject.kind === "booking") {
    const booking = await BookingModel.findById(rec.subject.id).select("status item.id item.name").lean();
    if (!booking || booking.status === "cancelled") return "The booking was cancelled.";
    if (booking.item.id && !booking.item.id.equals(rec.subject.itemId))
      return `The booking moved to ${booking.item.name}.`;
  } else {
    const event = await EventModel.findById(rec.subject.id).select("status roomId roomName").lean();
    if (!event || event.status === "archived") return "The event was archived.";
    if (!event.roomId) return "The event no longer uses a MakerSpace room.";
    if (!event.roomId.equals(rec.subject.itemId)) return `The event moved to ${event.roomName}.`;
  }
  return "No longer affected by this fault.";
}

// Re-evaluates every booking and event a ticket puts at risk.
export async function evaluateTicket(ticketId: Types.ObjectId | string): Promise<void> {
  const ticket = await TicketModel.findById(ticketId);
  if (!ticket) return closeForTicket(ticketId, "The ticket was deleted.");
  const at = now();
  await recordOutcomes(at);
  if (ticket.status === "closed") return closeForTicket(ticket._id, "The ticket was closed.");

  const subjects = ticket.status === "resolved" ? [] : await subjectsAtRisk(ticket, at);
  if (subjects.length > 0) {
    const predictor = await createPredictor(ticket._id);
    const features = await featuresAt(ticket);
    for (const subject of subjects) {
      const evaluation = await evaluate(ticket, subject, predictor, features, at);
      await saveEvaluation(ticket, subject, evaluation);
    }
  }
  const atRisk = new Set(subjects.map((s) => `${s.kind}:${s.id}`));
  const others = await RecommendationModel.find({ ticketId: ticket._id, status: { $in: OPEN } });
  for (const rec of others) {
    if (atRisk.has(`${rec.subject.kind}:${rec.subject.id}`)) continue;
    await closeRec(
      rec,
      ticket.status === "resolved" ? "The repair is done, so the room is ready." : await noLongerAtRiskReason(rec, at),
    );
  }
  await updateTicketPriority(ticket._id);
}

export async function closeForTicket(ticketId: Types.ObjectId | string, reason: string) {
  const open = await RecommendationModel.find({ ticketId, status: { $in: OPEN } });
  for (const rec of open) await closeRec(rec, reason);
}

// Something in the calendar changed (a booking made, cancelled or moved; an event's room or time changed). Rooms may
// have become free or busy, so every open fault is looked at again. A small MakerSpace has a handful at a time.
export async function onScheduleChanged(_subject?: { kind: "booking" | "event"; id: unknown }) {
  const open = await TicketModel.find({ status: { $in: ["open", "in-progress"] }, "item.id": { $ne: null } })
    .select("_id")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  for (const t of open) await evaluateTicket(t._id);
}

// The ticket's priority follows from what its faults threaten: a decision needed for something starting within four
// hours is urgent; any decision needed is high; bookings being watched make it medium; nothing at risk is low.
async function updateTicketPriority(ticketId: Types.ObjectId) {
  const ticket = await TicketModel.findById(ticketId).select("status");
  if (!ticket || ticket.status === "resolved" || ticket.status === "closed") return;
  const open = await RecommendationModel.find({ ticketId, status: { $in: OPEN } })
    .select("status subject.startsAt")
    .lean();
  const at = now().getTime();
  const needs = open.filter((r) => r.status === "needs_decision");
  const priority: TicketPriority = needs.some((r) => r.subject.startsAt.getTime() - at <= 4 * HOUR)
    ? "urgent"
    : needs.length > 0
      ? "high"
      : open.length > 0
        ? "medium"
        : "low";
  // Not counted as activity on the ticket (the admin list is sorted by last activity).
  await TicketModel.updateOne({ _id: ticketId }, { $set: { priority } }, { timestamps: false });
}

// Once a booking has started: was the repair done in time? Recorded for every recommendation, whatever was decided,
// so decisions can later be compared with what would have happened (research, future work (i) and (v)).
async function recordOutcomes(at: Date) {
  const due = await RecommendationModel.find({ outcome: null, "subject.startsAt": { $lte: at } }).limit(200);
  for (const rec of due) {
    const ticket = await TicketModel.findById(rec.ticketId).select("history").lean();
    const resolvedAt = ticket?.history?.find((h) => h.action === "status" && h.to === "resolved")?.at ?? null;
    rec.outcome = {
      readyInTime: ticket ? Boolean(resolvedAt && resolvedAt <= rec.subject.startsAt) : null,
      recordedAt: at,
    };
    if (rec.status !== "closed") {
      rec.status = "closed";
      rec.closedReason = "The booking has started.";
      rec.closedAt = at;
    }
    await rec.save();
  }
}

// Open recommendations nobody has refreshed for a while are re-evaluated when someone looks at them (the free
// hosting plan sleeps, so timed re-checks may be late).
async function refreshStale(filter: QueryFilter<Recommendation> = {}) {
  const at = now();
  await recordOutcomes(at);
  const stale = await RecommendationModel.find({
    ...filter,
    status: { $in: OPEN },
    updatedAt: { $lt: new Date(at.getTime() - STALE_MS) },
  })
    .select("ticketId")
    .lean();
  for (const ticketId of new Set(stale.map((r) => String(r.ticketId)))) await evaluateTicket(ticketId);
}

registerJobHandler("recommendation_recheck", async (payload) => {
  const rec = await RecommendationModel.findById(String(payload.recommendationId)).select("ticketId status").lean();
  if (!rec) return;
  if (rec.status !== "closed") await evaluateTicket(rec.ticketId);
  else await recordOutcomes(now());
});

// --- Reading ----------------------------------------------------------------------------------------------------------

export function toView(rec: RecommendationDocument): RecommendationView {
  const s = rec.subject;
  return {
    id: String(rec._id),
    ticketId: String(rec.ticketId),
    ticketReference: rec.ticketReference,
    ticketTitle: rec.ticketTitle,
    faultType: rec.faultType as FaultType,
    severity: rec.severity as Severity,
    status: rec.status as RecommendationStatus,
    subject: {
      kind: s.kind as "booking" | "event",
      id: String(s.id),
      title: s.title,
      itemId: String(s.itemId),
      itemName: s.itemName,
      isRoom: s.isRoom,
      startsAt: s.startsAt.toISOString(),
      endsAt: s.endsAt.toISOString(),
      purpose: s.purpose as RecommendationView["subject"]["purpose"],
      attendees: s.attendees,
      importance: s.importance,
      ownerName: s.ownerName ?? "",
      reference: s.reference ?? "",
    },
    latest: rec.latest as Evaluation,
    decision: rec.decision
      ? {
          action: rec.decision.action as RecommendationAction,
          targetId: rec.decision.targetId ? String(rec.decision.targetId) : null,
          targetName: rec.decision.targetName ?? null,
          followedRecommendation: rec.decision.followedRecommendation,
          reason: rec.decision.reason ?? "",
          by: rec.decision.by,
          at: rec.decision.at.toISOString(),
        }
      : null,
    adviceChanged: rec.adviceChanged ?? false,
    closedReason: rec.closedReason ?? "",
    outcome: rec.outcome
      ? { readyInTime: rec.outcome.readyInTime ?? null, recordedAt: rec.outcome.recordedAt.toISOString() }
      : null,
    history: rec.history.map((h) => ({
      at: h.at.toISOString(),
      probabilityReady: h.probabilityReady,
      recommended: h.recommended as RecommendationAction,
      targetName: h.targetName ?? null,
    })),
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}

const STATUS_ORDER: Record<string, number> = { needs_decision: 0, monitoring: 1, closed: 2 };

export async function listRecommendations(query: AdminRecommendationsQuery) {
  const filter: QueryFilter<Recommendation> = {};
  if (query.ticketId) {
    if (!Types.ObjectId.isValid(query.ticketId)) throw notFound("Ticket not found");
    filter.ticketId = new Types.ObjectId(query.ticketId);
  }
  await refreshStale(filter);
  if (query.status === "open") filter.status = { $in: OPEN };
  else if (query.status) filter.status = query.status;
  const recs = await RecommendationModel.find(filter)
    .sort({ "subject.startsAt": query.status === "closed" ? -1 : 1 })
    .limit(200);
  recs.sort((a, b) => STATUS_ORDER[a.status]! - STATUS_ORDER[b.status]!);
  const counts = await RecommendationModel.aggregate<{ _id: string; count: number }>([
    { $match: query.ticketId ? { ticketId: filter.ticketId } : {} },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  return {
    recommendations: recs.map(toView),
    statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.count])) as Partial<
      Record<RecommendationStatus, number>
    >,
  };
}

async function findRec(id: string) {
  const rec = Types.ObjectId.isValid(id) ? await RecommendationModel.findById(id) : null;
  if (!rec) throw notFound("Recommendation not found");
  return rec;
}

export async function getRecommendation(id: string) {
  const rec = await findRec(id);
  if (OPEN.includes(rec.status as RecommendationStatus) && rec.updatedAt.getTime() < now().getTime() - STALE_MS) {
    await evaluateTicket(rec.ticketId);
  }
  return toView(await findRec(id));
}

export async function refreshRecommendation(id: string) {
  const rec = await findRec(id);
  await evaluateTicket(rec.ticketId);
  return toView(await findRec(id));
}

export const countNeedingDecision = () => RecommendationModel.countDocuments({ status: "needs_decision" });

// --- Deciding ---------------------------------------------------------------------------------------------------------

// The admin's decision. The recommendation is refreshed first, so the choice is checked against the current state
// (a room may have been booked meanwhile); then the app carries it out and tells the people involved.
export async function decideRecommendation(admin: UserDocument, id: string, input: DecideRecommendationInput) {
  const first = await findRec(id);
  if (first.status === "closed") throw conflict(`This is already settled: ${first.closedReason || "closed"}`);
  await evaluateTicket(first.ticketId);
  const rec = await findRec(id);
  if (rec.status === "closed") throw conflict(`Things changed: ${rec.closedReason}`);

  const e = rec.latest as Evaluation;
  const chosen = e.actions.find(
    (a) => a.action === input.action && (input.action !== "move" || a.target?.id === input.targetId),
  );
  if (!chosen) {
    const why = e.notPossible.find((n) => n.action === input.action)?.reason;
    throw conflict(
      `That option is no longer possible${why ? `: ${why}` : ""}. The recommendation has been updated; please look again.`,
    );
  }
  const followed =
    e.recommended === input.action && (input.action !== "move" || e.recommendedTargetId === input.targetId);
  if (!followed && input.reason.trim().length < 3) {
    throw validationFailed([
      { path: "reason", msg: "Say briefly why you chose differently (it helps improve the advice)" },
    ]);
  }

  const ticket = await TicketModel.findById(rec.ticketId);
  const at = now();
  const subject = rec.subject;
  const faultText = `${faultLabel(rec.faultType).toLowerCase()} fault in ${subject.itemName}`;
  let closedReason = "";

  if (input.action === "move") {
    const targetName = chosen.target!.name;
    if (subject.kind === "booking") {
      const booking = await moveBooking(subject.id, input.targetId!, `${faultText} (${rec.ticketReference})`);
      if (booking.userId) {
        await notifications.notifyUser(booking.userId, {
          type: "booking_moved",
          title: `Your booking moved to ${targetName}`,
          body: `${subject.itemName} has a ${faultLabel(rec.faultType).toLowerCase()} fault, so the MakerSpace team moved your booking at ${timeOf(subject.startsAt)} to ${targetName}. The time and price stay the same.`,
          link: "/dashboard?tab=bookings",
        });
      }
    } else {
      await moveEventToRoom(subject.id, input.targetId!);
    }
    closedReason = `Moved to ${targetName}.`;
  } else if (input.action === "reschedule") {
    if (subject.kind === "booking") {
      await cancelBooking(admin, String(subject.id), {
        reason: `${subject.itemName} has a ${faultLabel(rec.faultType).toLowerCase()} fault. Please book another time; sorry for the trouble.`,
      });
      closedReason = "Cancelled; the member was asked to book another time.";
    } else {
      closedReason = "To be rescheduled: change the event's dates on its page.";
    }
  } else if (input.action === "proceed" && subject.kind === "booking" && subject.ownerUserId) {
    await notifications.notifyUser(subject.ownerUserId, {
      type: "booking_moved",
      title: `Your booking goes ahead`,
      body: `Heads-up: the ${faultText} isn't fixed yet. Your booking at ${timeOf(subject.startsAt)} goes ahead as planned.`,
      link: "/dashboard?tab=bookings",
    });
  }

  // Carrying out the decision may itself have refreshed the record (cancelling a booking re-checks the calendar).
  const settled = await findRec(id);
  settled.decision = {
    action: input.action,
    targetId: chosen.target ? new Types.ObjectId(chosen.target.id) : null,
    targetName: chosen.target?.name ?? null,
    followedRecommendation: followed,
    recommended: e.recommended,
    probabilityReady: e.probabilityReady,
    reason: input.reason.trim(),
    by: admin.name,
    byUserId: admin._id,
    at,
  };
  settled.adviceChanged = false;
  if (closedReason) {
    settled.status = "closed";
    settled.closedReason = closedReason;
    settled.closedAt = at;
  } else {
    settled.status = "monitoring";
  }
  await settled.save();
  logger.info(
    { recommendation: String(rec._id), action: input.action, followed, ticket: rec.ticketReference },
    "Recommendation decided",
  );
  // Rooms changed hands: other bookings at risk (from any fault) are looked at again.
  if (EXECUTED.includes(input.action)) await onScheduleChanged();
  else if (ticket) await updateTicketPriority(ticket._id);
  return toView(await findRec(id));
}

// --- Repair estimates (Settings) --------------------------------------------------------------------------------------

export async function listEstimates() {
  return (await createPredictor()).estimates();
}

export async function saveEstimates(input: RepairEstimatesInput, admin: UserDocument) {
  await setTypicalHours(input, admin._id);
  await onScheduleChanged();
  return listEstimates();
}
