import {
  currentMonth,
  currentWeekStart,
  makerspaceDateKey,
  type BudgetEntryInput,
  type BudgetEntryView,
  type BudgetKind,
  type BudgetSummary,
  type MilestoneInput,
  type MilestoneView,
  type ProgressUpdateInput,
  type ProgressUpdateView,
  type StartupMessageView,
  type UpdateType,
} from "@makershub/shared";
import { Types } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, forbidden, notFound, validationFailed } from "../../lib/errors.js";
import { isDuplicateKeyError } from "../../db/transaction.js";
import { isOwnStoredFileUrl } from "../../lib/storage.js";
import { MentorModel, MentorshipModel } from "../mentors/mentor.model.js";
import * as notifications from "../notifications/notification.service.js";
import { UserModel } from "../users/user.model.js";
import {
  actorFor,
  adminStartupLink,
  assertActive,
  dashboardLink,
  notifyTeam,
  storedActor,
  toActor,
  type StartupAccess,
  assertTeamCanWrite,
} from "./startup.access.js";
import { BudgetEntryModel, MilestoneModel, ProgressUpdateModel, StartupMessageModel } from "./startup-records.model.js";
import type { StartupDocument } from "./startup.model.js";

const UPDATE_LABELS: Record<UpdateType, string> = {
  weekly: "weekly update",
  monthly: "monthly review",
  daily: "daily log",
};

// --- Progress updates ---------------------------------------------------------------------------------------------

const toUpdateView = (update: InstanceType<typeof ProgressUpdateModel>): ProgressUpdateView => ({
  id: String(update._id),
  type: update.type,
  period: update.period,
  fields: (update.fields ?? {}) as Record<string, unknown>,
  author: toActor(update.author),
  comments: update.comments.map((c) => ({
    id: String(c._id),
    author: toActor(c.author),
    body: c.body,
    createdAt: c.createdAt.toISOString(),
  })),
  createdAt: update.createdAt.toISOString(),
  updatedAt: update.updatedAt.toISOString(),
});

export async function listUpdates({ startup }: StartupAccess, type?: UpdateType) {
  const updates = await ProgressUpdateModel.find({ startupId: startup._id, ...(type ? { type } : {}) })
    .sort({ period: -1, createdAt: -1 })
    .limit(200);
  return updates.map(toUpdateView);
}

// Updates are written for the current period or one that has passed, never for the future.
function assertPeriodNotFuture(input: ProgressUpdateInput) {
  const at = now();
  const limit =
    input.type === "weekly"
      ? currentWeekStart(at)
      : input.type === "monthly"
        ? currentMonth(at)
        : makerspaceDateKey(at);
  if (input.period > limit)
    throw validationFailed([{ path: "period", msg: "You can't write an update for the future" }]);
}

async function mentorsOf(startup: StartupDocument) {
  const mentorships = await MentorshipModel.find({ startupId: startup._id, state: "accepted" }).select("mentorId");
  const mentors = await MentorModel.find({ _id: { $in: mentorships.map((m) => m.mentorId) } }).select("email");
  return UserModel.find({ email: { $in: mentors.map((m) => m.email) } }).select("_id");
}

function trackLatest(startup: StartupDocument, input: ProgressUpdateInput) {
  if (input.type === "weekly" && (!startup.lastWeeklyPeriod || input.period > startup.lastWeeklyPeriod)) {
    startup.lastWeeklyPeriod = input.period;
  }
  if (input.type === "monthly" && (!startup.lastMonthlyPeriod || input.period > startup.lastMonthlyPeriod)) {
    startup.lastMonthlyPeriod = input.period;
  }
}

export async function createUpdate(access: StartupAccess, input: ProgressUpdateInput) {
  const { startup, user, role } = access;
  assertActive(startup);
  assertPeriodNotFuture(input);
  const { type, period, ...fields } = input;
  let update;
  try {
    update = await ProgressUpdateModel.create({
      startupId: startup._id,
      type,
      period,
      fields,
      author: storedActor(actorFor(user, role)),
    });
  } catch (error) {
    if (isDuplicateKeyError(error))
      throw conflict(`There is already a ${UPDATE_LABELS[type]} for this period. Edit it instead.`);
    throw error;
  }
  trackLatest(startup, input);
  await startup.save();

  if (type !== "daily") {
    const notice = {
      type: "startup_update" as const,
      title: `${startup.profile.name} posted its ${UPDATE_LABELS[type]}`,
      body: `By ${user.name}`,
    };
    await notifications.notifyAdmins({ ...notice, link: adminStartupLink(startup, "progress") });
    const mentorUsers = await mentorsOf(startup);
    await Promise.all(
      mentorUsers.map((u) => notifications.notifyUser(u._id, { ...notice, link: dashboardLink(startup, "progress") })),
    );
  }
  return toUpdateView(update);
}

async function findUpdate(startup: StartupDocument, id: string) {
  const update = Types.ObjectId.isValid(id)
    ? await ProgressUpdateModel.findOne({ _id: id, startupId: startup._id })
    : null;
  if (!update) throw notFound("Update not found");
  return update;
}

export async function editUpdate(access: StartupAccess, id: string, input: ProgressUpdateInput) {
  assertActive(access.startup);
  const update = await findUpdate(access.startup, id);
  if (update.type !== input.type || update.period !== input.period) {
    throw validationFailed([{ path: "period", msg: "The type and period of an update can't be changed" }]);
  }
  const { type: _type, period: _period, ...fields } = input;
  update.fields = fields;
  update.markModified("fields");
  await update.save();
  return toUpdateView(update);
}

export async function commentOnUpdate(access: StartupAccess, id: string, body: string) {
  assertTeamCanWrite(access);
  const { startup, user, role } = access;
  const update = await findUpdate(startup, id);
  update.comments.push({ author: storedActor(actorFor(user, role)), body });
  await update.save();
  const who = role === "admin" ? "The incubation centre" : user.name;
  const notice = {
    type: "startup_update" as const,
    title: `${who} commented on ${startup.profile.name}'s ${UPDATE_LABELS[update.type]}`,
    body: body.slice(0, 140),
  };
  await notifyTeam(startup._id, { ...notice, link: dashboardLink(startup, "progress") }, user._id);
  if (role !== "admin") await notifications.notifyAdmins({ ...notice, link: adminStartupLink(startup, "progress") });
  return toUpdateView(update);
}

// --- Milestones ---------------------------------------------------------------------------------------------------

const toMilestoneView = (m: InstanceType<typeof MilestoneModel>): MilestoneView => ({
  id: String(m._id),
  title: m.title,
  description: m.description ?? "",
  targetDate: m.targetDate ?? "",
  status: m.status,
  doneAt: m.doneAt?.toISOString() ?? null,
  createdAt: m.createdAt.toISOString(),
});

export async function listMilestones({ startup }: StartupAccess) {
  const milestones = await MilestoneModel.find({ startupId: startup._id }).sort({
    status: 1,
    targetDate: 1,
    createdAt: 1,
  });
  return milestones.map(toMilestoneView);
}

export async function saveMilestone(access: StartupAccess, input: MilestoneInput, id?: string) {
  assertActive(access.startup);
  const milestone = id
    ? Types.ObjectId.isValid(id)
      ? await MilestoneModel.findOne({ _id: id, startupId: access.startup._id })
      : null
    : new MilestoneModel({ startupId: access.startup._id });
  if (!milestone) throw notFound("Milestone not found");
  const becameDone = input.status === "done" && milestone.status !== "done";
  milestone.set(input);
  milestone.doneAt = input.status === "done" ? (becameDone ? now() : milestone.doneAt) : null;
  await milestone.save();
  if (becameDone) {
    await notifications.notifyAdmins({
      type: "startup_update",
      title: `${access.startup.profile.name} completed a milestone: ${milestone.title}`,
      link: adminStartupLink(access.startup, "progress"),
    });
  }
  return toMilestoneView(milestone);
}

export async function deleteMilestone(access: StartupAccess, id: string) {
  assertTeamCanWrite(access);
  const { startup } = access;
  const result = Types.ObjectId.isValid(id)
    ? await MilestoneModel.deleteOne({ _id: id, startupId: startup._id })
    : null;
  if (!result?.deletedCount) throw notFound("Milestone not found");
}

// --- Budget -------------------------------------------------------------------------------------------------------

const toBudgetView = (e: InstanceType<typeof BudgetEntryModel>): BudgetEntryView => ({
  id: String(e._id),
  kind: e.kind,
  amount: e.amount,
  date: e.date,
  title: e.title,
  category: e.category,
  party: e.party ?? "",
  note: e.note ?? "",
  receiptUrl: e.receiptUrl ?? "",
  addedBy: toActor(e.addedBy),
  createdAt: e.createdAt.toISOString(),
});

export async function getBudget({
  startup,
}: StartupAccess): Promise<{ entries: BudgetEntryView[]; summary: BudgetSummary }> {
  const entries = await BudgetEntryModel.find({ startupId: startup._id }).sort({ date: -1, createdAt: -1 });
  const totals = { inflow: 0, outflow: 0 };
  const byCategory = new Map<string, { kind: BudgetKind; category: string; amount: number }>();
  const byMonth = new Map<string, { month: string; inflow: number; outflow: number }>();
  for (const entry of entries) {
    const kind = entry.kind as BudgetKind;
    totals[kind] += entry.amount;
    const categoryKey = `${kind}:${entry.category}`;
    const category = byCategory.get(categoryKey) ?? { kind, category: entry.category, amount: 0 };
    category.amount += entry.amount;
    byCategory.set(categoryKey, category);
    const month = entry.date.slice(0, 7);
    const row = byMonth.get(month) ?? { month, inflow: 0, outflow: 0 };
    row[kind] += entry.amount;
    byMonth.set(month, row);
  }
  return {
    entries: entries.map(toBudgetView),
    summary: {
      totalIn: totals.inflow,
      totalOut: totals.outflow,
      balance: totals.inflow - totals.outflow,
      byCategory: [...byCategory.values()].sort((a, b) => b.amount - a.amount),
      byMonth: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
    },
  };
}

export async function saveBudgetEntry(access: StartupAccess, input: BudgetEntryInput, id?: string) {
  assertActive(access.startup);
  // A record of money that has moved: not a future date.
  if (input.date > makerspaceDateKey(now())) {
    throw validationFailed([{ path: "date", msg: "The date can't be in the future" }]);
  }
  if (input.receiptUrl && !isOwnStoredFileUrl(input.receiptUrl)) {
    throw validationFailed([{ path: "receiptUrl", msg: "Upload the receipt from this page" }]);
  }
  const entry = id
    ? Types.ObjectId.isValid(id)
      ? await BudgetEntryModel.findOne({ _id: id, startupId: access.startup._id })
      : null
    : new BudgetEntryModel({ startupId: access.startup._id, addedBy: storedActor(actorFor(access.user, access.role)) });
  if (!entry) throw notFound("Entry not found");
  entry.set(input);
  await entry.save();
  return toBudgetView(entry);
}

export async function deleteBudgetEntry(access: StartupAccess, id: string) {
  assertTeamCanWrite(access);
  const { startup } = access;
  const result = Types.ObjectId.isValid(id)
    ? await BudgetEntryModel.deleteOne({ _id: id, startupId: startup._id })
    : null;
  if (!result?.deletedCount) throw notFound("Entry not found");
}

// --- Messages with the incubation centre --------------------------------------------------------------------------

const toMessageView = (m: InstanceType<typeof StartupMessageModel>): StartupMessageView => ({
  id: String(m._id),
  side: m.side,
  author: toActor(m.author),
  body: m.body,
  createdAt: m.createdAt.toISOString(),
});

const sideOf = (access: StartupAccess) => {
  if (access.role === "mentor") throw forbidden("Messages are between the team and the incubation centre");
  return access.role === "admin" ? "admin" : "startup";
};

// The thread, newest last. Opening it marks it read for the viewer's side.
export async function listMessages(access: StartupAccess, before?: string) {
  const side = sideOf(access);
  const filter: Record<string, unknown> = { startupId: access.startup._id };
  if (before && Types.ObjectId.isValid(before)) filter._id = { $lt: new Types.ObjectId(before) };
  const messages = await StartupMessageModel.find(filter).sort({ _id: -1 }).limit(51);
  const page = messages.slice(0, 50).reverse();
  const newest = page.at(-1);
  if (!before && newest) {
    access.startup.set(`messagesReadUpTo.${side}`, newest._id);
    await access.startup.save();
  }
  return { messages: page.map(toMessageView), hasMore: messages.length > 50 };
}

export async function sendMessage(access: StartupAccess, body: string) {
  assertTeamCanWrite(access);
  const { startup, user, role } = access;
  const side = sideOf(access);
  const message = await StartupMessageModel.create({
    startupId: startup._id,
    side,
    author: storedActor(actorFor(user, role)),
    body,
  });
  startup.lastMessageId = message._id;
  startup.lastMessageSide = side;
  startup.set(`messagesReadUpTo.${side}`, message._id);
  await startup.save();
  if (side === "admin") {
    await notifyTeam(startup._id, {
      type: "startup_message",
      title: `New message from the incubation centre`,
      body: body.slice(0, 140),
      link: dashboardLink(startup, "messages"),
    });
  } else {
    await notifications.notifyAdmins({
      type: "startup_message",
      title: `${startup.profile.name}: new message from ${user.name}`,
      body: body.slice(0, 140),
      link: adminStartupLink(startup, "messages"),
    });
    await notifyTeam(
      startup._id,
      {
        type: "startup_message",
        title: `${user.name} wrote to the incubation centre`,
        body: body.slice(0, 140),
        link: dashboardLink(startup, "messages"),
      },
      user._id,
    );
  }
  return toMessageView(message);
}
