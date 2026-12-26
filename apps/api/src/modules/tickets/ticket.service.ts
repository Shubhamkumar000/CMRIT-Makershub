import {
  ADMIN_TICKETS_PAGE_SIZE,
  TICKET_REOPEN_DAYS,
  type AdminTicketsQuery,
  type AdminUpdateTicketInput,
  type CreateTicketInput,
  type ReopenTicketInput,
  type TicketActor,
  type TicketImpact,
  type TicketStatus,
  type TicketSummary,
  type TicketView,
  FAULT_TYPE_INFO,
  guessFaultType,
  type FaultType,
  type Severity,
} from "@makershub/shared";
import { Types, type QueryFilter } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, notFound, validationFailed } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import { nextSequence, padNumber } from "../../lib/sequence.js";
import { isOwnStoredFileUrl } from "../../lib/storage.js";
import { BookingModel } from "../bookings/booking.model.js";
import { InventoryModel } from "../inventory/inventory.model.js";
import { withAncestors, withDescendants } from "../inventory/inventory.service.js";
import * as notifications from "../notifications/notification.service.js";
import * as recommendationTriggers from "../recommendations/triggers.js";
import { isAdmin, type UserDocument } from "../users/user.model.js";
import { TicketModel, type Ticket, type TicketDocument } from "./ticket.model.js";

const DAY = 24 * 60 * 60 * 1000;
export const IMPACT_HORIZON_HOURS = 48;

const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  "in-progress": "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

const SYSTEM: TicketActor = { id: null, name: "System", role: "system" };

const actorOf = (user: UserDocument) => ({
  id: user._id,
  name: user.name,
  role: isAdmin(user) ? ("admin" as const) : ("member" as const),
});

const memberLink = (ticket: TicketDocument) => `/tickets/${ticket._id}`;
const adminLink = (ticket: TicketDocument) => `/admin/tickets/${ticket._id}`;

// Resolved tickets close on their own once the reopen window has passed. Run before reads, so no scheduler is needed
// (the API may be asleep on the free hosting plan).
export async function closeStaleTickets() {
  const at = now();
  await TicketModel.updateMany(
    { status: "resolved", resolvedAt: { $lte: new Date(at.getTime() - TICKET_REOPEN_DAYS * DAY) } },
    {
      $set: { status: "closed", closedAt: at },
      $push: { history: { at, by: SYSTEM, action: "auto-closed", from: "resolved", to: "closed" } },
    },
  );
}

export async function createTicket(user: UserDocument, input: CreateTicketInput) {
  const item = input.itemId
    ? await InventoryModel.findOne({ _id: input.itemId, status: "active", reportable: { $ne: false } }).select(
        "name category location kind equipmentType",
      )
    : null;
  if (input.itemId && !item) throw validationFailed([{ path: "itemId", msg: "Pick an item from the list" }]);
  if (input.photos.some((url) => !isOwnStoredFileUrl(url))) {
    throw validationFailed([{ path: "photos", msg: "Photos must be uploaded through the form" }]);
  }

  // Equipment faults are of the equipment's type; for a room (or a place not in the catalogue) the reporter said
  // what the problem is. Failing both, a guess from the words used. The admin can correct it when triaging.
  const itemType = item && item.kind !== "room" ? (item.equipmentType as FaultType) : null;
  const faultType: FaultType =
    (itemType && itemType !== "OTHER" ? itemType : null) ??
    input.faultType ??
    guessFaultType(input.title, input.description, item?.name ?? "");

  const at = now();
  const ticket = await TicketModel.create({
    reference: `TKT-${padNumber(await nextSequence("ticket"), 5)}`,
    userId: user._id,
    reporter: { name: user.name, email: user.email },
    item: item ? { id: item._id, name: item.name, category: item.category, location: item.location ?? "" } : null,
    location: input.location,
    title: input.title,
    description: input.description,
    photos: input.photos,
    faultType,
    severity: input.severity,
    history: [{ at, by: actorOf(user), action: "created", from: null, to: "open" }],
  });
  // Bookings this fault puts at risk get a recommendation for the admin.
  await recommendationTriggers.ticketChanged(ticket._id);

  await notifications.notifyAdmins({
    type: "ticket_created",
    title: `New ticket ${ticket.reference}: ${ticket.title}`,
    body: `${user.name} · ${ticket.item?.name ?? ticket.location}`,
    link: adminLink(ticket),
  });
  return toTicketView(ticket, user);
}

// Reporters see their own tickets; to anyone else (except admins) a ticket does not exist.
async function findVisibleTicket(viewer: UserDocument, id: string) {
  await closeStaleTickets();
  const ticket = Types.ObjectId.isValid(id) ? await TicketModel.findById(id) : null;
  if (!ticket || (!isAdmin(viewer) && !ticket.userId.equals(viewer._id))) throw notFound("Ticket not found");
  return ticket;
}

export async function getTicket(viewer: UserDocument, id: string) {
  return toTicketView(await findVisibleTicket(viewer, id), viewer);
}

export async function listTicketsForUser(user: UserDocument) {
  await closeStaleTickets();
  const tickets = await TicketModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(200);
  return tickets.map(toTicketSummary);
}

export async function listTicketsForAdmin(query: AdminTicketsQuery) {
  await closeStaleTickets();
  const conditions: QueryFilter<Ticket>[] = [];
  if (query.status === "active") conditions.push({ status: { $in: ["open", "in-progress"] } });
  else if (query.status) conditions.push({ status: query.status });
  if (query.itemId) conditions.push({ "item.id": new Types.ObjectId(query.itemId) });
  if (query.q) {
    const pattern = containsInsensitive(query.q);
    conditions.push({
      $or: [
        { reference: pattern },
        { title: pattern },
        { "item.name": pattern },
        { location: pattern },
        { "reporter.name": pattern },
        { "reporter.email": pattern },
      ],
    });
  }
  const filter = conditions.length > 0 ? { $and: conditions } : {};
  const [tickets, total, counts] = await Promise.all([
    // Latest activity first, so a reply or a reopen on an older ticket comes back to the top.
    TicketModel.find(filter)
      .sort({ updatedAt: -1 })
      .skip((query.page - 1) * ADMIN_TICKETS_PAGE_SIZE)
      .limit(ADMIN_TICKETS_PAGE_SIZE),
    TicketModel.countDocuments(filter),
    TicketModel.aggregate<{ _id: TicketStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return {
    tickets: tickets.map(toTicketSummary),
    total,
    page: query.page,
    pageSize: ADMIN_TICKETS_PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.map((row) => [row._id, row.count])) as Partial<
      Record<TicketStatus, number>
    >,
  };
}

export async function addComment(viewer: UserDocument, id: string, body: string) {
  const ticket = await findVisibleTicket(viewer, id);
  if (ticket.status === "closed") throw conflict("This ticket is closed. Please raise a new ticket.");

  ticket.comments.push({ author: actorOf(viewer), body });
  await ticket.save();

  if (isAdmin(viewer)) {
    await notifications.notifyUser(ticket.userId, {
      type: "ticket_comment",
      title: `New reply on ${ticket.reference}`,
      body: body.slice(0, 140),
      link: memberLink(ticket),
    });
  } else {
    await notifications.notifyAdmins({
      type: "ticket_comment",
      title: `${viewer.name} replied on ${ticket.reference}`,
      body: body.slice(0, 140),
      link: adminLink(ticket),
    });
  }
  return toTicketView(ticket, viewer);
}

const reopenableUntil = (ticket: TicketDocument) =>
  ticket.status === "resolved" && ticket.resolvedAt
    ? new Date(ticket.resolvedAt.getTime() + TICKET_REOPEN_DAYS * DAY)
    : null;

export async function reopenTicket(user: UserDocument, id: string, input: ReopenTicketInput) {
  const ticket = await findVisibleTicket(user, id);
  if (!ticket.userId.equals(user._id)) throw notFound("Ticket not found");
  const until = reopenableUntil(ticket);
  if (!until || now() >= until) {
    throw conflict(
      ticket.status === "resolved" || ticket.status === "closed"
        ? `Tickets can be reopened within ${TICKET_REOPEN_DAYS} days of being resolved. Please raise a new ticket.`
        : "Only resolved tickets can be reopened",
    );
  }

  const at = now();
  ticket.history.push({ at, by: actorOf(user), action: "reopened", from: ticket.status, to: "open" });
  ticket.comments.push({ author: actorOf(user), body: `Reopened: ${input.reason}` });
  ticket.status = "open";
  ticket.resolvedAt = null;
  await ticket.save();
  await recommendationTriggers.ticketChanged(ticket._id);

  await notifications.notifyAdmins({
    type: "ticket_reopened",
    title: `${ticket.reference} was reopened`,
    body: `${user.name}: ${input.reason.slice(0, 120)}`,
    link: adminLink(ticket),
  });
  return toTicketView(ticket, user);
}

export async function updateTicketAsAdmin(admin: UserDocument, id: string, input: AdminUpdateTicketInput) {
  const ticket = await findVisibleTicket(admin, id);
  const at = now();
  const by = actorOf(admin);
  const previousStatus = ticket.status as TicketStatus;
  const statusChanged = input.status !== undefined && input.status !== previousStatus;

  if (statusChanged) {
    ticket.history.push({ at, by, action: "status", from: previousStatus, to: input.status });
    ticket.status = input.status!;
    ticket.resolvedAt = input.status === "resolved" ? at : null;
    ticket.closedAt = input.status === "closed" ? at : null;
  }
  if (input.assignedTo !== undefined && input.assignedTo !== ticket.assignedTo) {
    ticket.history.push({ at, by, action: "assigned", from: ticket.assignedTo || null, to: input.assignedTo || null });
    ticket.assignedTo = input.assignedTo;
  }
  const typeChanged = input.faultType !== undefined && input.faultType !== ticket.faultType;
  const severityChanged = input.severity !== undefined && input.severity !== ticket.severity;
  if (typeChanged || severityChanged) {
    const describe = (type: string, severity: string) =>
      `${FAULT_TYPE_INFO[type as FaultType]?.label ?? type}, ${severity}`;
    ticket.history.push({
      at,
      by,
      action: "triaged",
      from: describe(ticket.faultType ?? "OTHER", ticket.severity ?? "major"),
      to: describe(input.faultType ?? ticket.faultType ?? "OTHER", input.severity ?? ticket.severity ?? "major"),
    });
    if (input.faultType !== undefined) ticket.faultType = input.faultType;
    if (input.severity !== undefined) ticket.severity = input.severity;
  }
  if (input.note) ticket.comments.push({ author: by, body: input.note });
  await ticket.save();
  // The status, kind of fault or severity changed what the bookings at risk should do.
  if (statusChanged || typeChanged || severityChanged) await recommendationTriggers.ticketChanged(ticket._id);

  if (statusChanged || input.note) {
    const status = STATUS_LABELS[ticket.status as TicketStatus];
    await notifications.notifyUser(ticket.userId, {
      type: statusChanged ? "ticket_status_changed" : "ticket_comment",
      title: statusChanged ? `${ticket.reference} is now ${status}` : `New reply on ${ticket.reference}`,
      body: input.note
        ? input.note.slice(0, 140)
        : ticket.status === "resolved"
          ? `If it is not fixed, you can reopen it within ${TICKET_REOPEN_DAYS} days.`
          : ticket.title,
      link: memberLink(ticket),
    });
  }
  return toTicketView(ticket, admin);
}

export async function deleteTicket(id: string) {
  const ticket = Types.ObjectId.isValid(id) ? await TicketModel.findByIdAndDelete(id) : null;
  if (!ticket) throw notFound("Ticket not found");
  await recommendationTriggers.ticketDeleted(ticket._id);
}

// Confirmed bookings over the next hours that use the broken item, the room or item it sits inside, or anything
// inside it. A broken projector inside "Seminar Room A" affects the room's bookings; a power cut in the
// "Electronics Lab" affects the bookings of every machine in the lab.
export async function getTicketImpact(id: string, horizonHours = IMPACT_HORIZON_HOURS): Promise<TicketImpact> {
  const ticket = Types.ObjectId.isValid(id) ? await TicketModel.findById(id).select("item") : null;
  if (!ticket) throw notFound("Ticket not found");
  const affectedItems = ticket.item?.id
    ? [...(await withAncestors(ticket.item.id)), ...(await withDescendants(ticket.item.id))]
    : [];
  if (affectedItems.length === 0) return { horizonHours, affectedItems: [], bookings: [] };

  const at = now();
  const bookings = await BookingModel.find({
    "item.id": { $in: affectedItems.map((item) => item._id) },
    status: "confirmed",
    endsAt: { $gt: at },
    startsAt: { $lt: new Date(at.getTime() + horizonHours * 60 * 60 * 1000) },
  })
    .sort({ startsAt: 1 })
    .limit(100);

  return {
    horizonHours,
    affectedItems: affectedItems.map((item) => ({ id: String(item._id), name: item.name })),
    bookings: bookings.map((booking) => ({
      id: String(booking._id),
      invoiceNumber: booking.invoiceNumber,
      itemId: String(booking.item.id),
      itemName: booking.item.name,
      customerName: booking.customer.name,
      customerPhone: booking.customer.phone ?? "",
      startsAt: booking.startsAt!.toISOString(),
      endsAt: booking.endsAt!.toISOString(),
    })),
  };
}

// --- API shape ------------------------------------------------------------------------------------------------------

const actorView = (actor: { id?: Types.ObjectId | null; name: string; role: string }): TicketActor => ({
  id: actor.id ? String(actor.id) : null,
  name: actor.name,
  role: actor.role as TicketActor["role"],
});

export function toTicketSummary(ticket: TicketDocument): TicketSummary {
  return {
    id: String(ticket._id),
    reference: ticket.reference,
    title: ticket.title,
    item: ticket.item
      ? {
          id: ticket.item.id ? String(ticket.item.id) : null,
          name: ticket.item.name,
          category: ticket.item.category ?? "",
          location: ticket.item.location ?? "",
        }
      : null,
    location: ticket.location ?? "",
    status: (ticket.status ?? "open") as TicketStatus,
    priority: ticket.priority ?? null,
    faultType: (ticket.faultType ?? "OTHER") as FaultType,
    severity: (ticket.severity ?? "major") as Severity,
    assignedTo: ticket.assignedTo ?? "",
    reporter: { id: String(ticket.userId), name: ticket.reporter.name, email: ticket.reporter.email },
    commentCount: ticket.comments.length,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
  };
}

export function toTicketView(ticket: TicketDocument, viewer: UserDocument): TicketView {
  const isReporter = ticket.userId.equals(viewer._id);
  const until = reopenableUntil(ticket);
  return {
    ...toTicketSummary(ticket),
    description: ticket.description,
    photos: ticket.photos ?? [],
    comments: ticket.comments.map((comment) => ({
      id: String(comment._id),
      author: actorView(comment.author),
      body: comment.body,
      createdAt: comment.createdAt!.toISOString(),
    })),
    history: ticket.history.map((entry) => ({
      at: entry.at.toISOString(),
      by: actorView(entry.by),
      action: entry.action as TicketView["history"][number]["action"],
      from: entry.from ?? null,
      to: entry.to ?? null,
    })),
    reopenableUntil: isReporter && until ? until.toISOString() : null,
    canReopen: isReporter && !!until && now() < until,
    canComment: ticket.status !== "closed",
  };
}
