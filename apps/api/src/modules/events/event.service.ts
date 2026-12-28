import {
  ADMIN_EVENTS_PAGE_SIZE,
  type AdminEventsQuery,
  type EventInput,
  type EventStatus,
  type EventView,
  type UpdateEventInput,
} from "@makershub/shared";
import { randomBytes } from "node:crypto";
import { Types, type QueryFilter } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, notFound, validationFailed } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import { isOwnStoredFileUrl } from "../../lib/storage.js";
import { BookingModel } from "../bookings/booking.model.js";
import { InventoryModel } from "../inventory/inventory.model.js";
import { RecommendationModel } from "../recommendations/recommendation.model.js";
import * as recommendationTriggers from "../recommendations/triggers.js";
import { slugify } from "../startups/startup.service.js";
import { EventModel, type Event, type EventDocument } from "./event.model.js";

export const toEventView = (e: EventDocument): EventView => ({
  id: String(e._id),
  slug: e.slug,
  title: e.title,
  type: e.type,
  summary: e.summary ?? "",
  posterUrl: e.posterUrl ?? "",
  photos: e.photos ?? [],
  startsAt: e.startsAt.toISOString(),
  endsAt: e.endsAt.toISOString(),
  mode: e.mode,
  venue: e.venue ?? "",
  roomId: e.roomId ? String(e.roomId) : null,
  roomName: e.roomId ? e.roomName || null : null,
  expectedAttendance: e.expectedAttendance ?? null,
  description: e.description ?? "",
  prizes: e.prizes ?? "",
  eligibility: e.eligibility ?? "",
  teamSize: e.teamSize ?? "",
  contactName: e.contactName ?? "",
  contactInfo: e.contactInfo ?? "",
  registrationUrl: e.registrationUrl ?? "",
  registrationDeadline: e.registrationDeadline?.toISOString() ?? "",
  results: e.results ?? "",
  status: e.status,
  publishedAt: e.publishedAt?.toISOString() ?? null,
  archivedAt: e.archivedAt?.toISOString() ?? null,
  createdAt: e.createdAt.toISOString(),
  updatedAt: e.updatedAt.toISOString(),
});

function assertOwnImages(input: Partial<EventInput>) {
  const urls = [input.posterUrl, ...(input.photos ?? [])].filter((u): u is string => Boolean(u));
  if (urls.some((url) => !isOwnStoredFileUrl(url))) {
    throw validationFailed([{ path: "posterUrl", msg: "Upload the poster and photos from this page" }]);
  }
}

async function uniqueSlug(title: string) {
  const base = slugify(title);
  if (!(await EventModel.exists({ slug: base }))) return base;
  for (;;) {
    const candidate = `${base}-${randomBytes(2).toString("hex")}`;
    if (!(await EventModel.exists({ slug: candidate }))) return candidate;
  }
}

// The room an event uses must be a MakerSpace room, and free of members' bookings for the event's time (members
// can't book it once the event holds it). Returns the stored room fields.
async function resolveRoom(
  roomId: string | null | undefined,
  window: { startsAt: Date; endsAt: Date },
  eventId: Types.ObjectId | null,
) {
  if (!roomId) return { roomId: null, roomName: "" };
  const room = Types.ObjectId.isValid(roomId) ? await InventoryModel.findById(roomId) : null;
  if (!room || room.status !== "active" || room.kind !== "room") {
    throw validationFailed([{ path: "roomId", msg: "Choose one of the MakerSpace rooms" }]);
  }
  const clashes = await BookingModel.countDocuments({
    "item.id": room._id,
    status: "confirmed",
    startsAt: { $lt: window.endsAt },
    endsAt: { $gt: window.startsAt },
  });
  if (clashes > 0) {
    throw conflict(
      `${room.name} has ${clashes} member booking${clashes === 1 ? "" : "s"} during the event. Move or cancel ${clashes === 1 ? "it" : "them"} from Bookings first, or choose another room.`,
    );
  }
  const otherEvent = await EventModel.findOne({
    _id: { $ne: eventId },
    roomId: room._id,
    status: { $ne: "archived" },
    startsAt: { $lt: window.endsAt },
    endsAt: { $gt: window.startsAt },
  }).select("title");
  if (otherEvent) throw conflict(`${room.name} is already taken by "${otherEvent.title}" at that time.`);
  return { roomId: room._id, roomName: room.name };
}

const toStored = (input: Partial<EventInput>) => ({
  ...input,
  roomId: undefined,
  ...(input.startsAt !== undefined ? { startsAt: new Date(input.startsAt) } : {}),
  ...(input.endsAt !== undefined ? { endsAt: new Date(input.endsAt) } : {}),
  ...(input.registrationDeadline !== undefined
    ? { registrationDeadline: input.registrationDeadline ? new Date(input.registrationDeadline) : null }
    : {}),
});

// --- Public -------------------------------------------------------------------------------------------------------

// Published events for the home page: those still to come or happening now first (soonest first), then the ones
// that have ended (most recent first). An event stays until the admin archives it.
export async function listPublicEvents() {
  const events = await EventModel.find({ status: "published" }).sort({ startsAt: 1 }).limit(100);
  const at = now().getTime();
  const current = events.filter((e) => e.endsAt.getTime() >= at);
  const ended = events.filter((e) => e.endsAt.getTime() < at).sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime());
  return [...current, ...ended].map(toEventView);
}

export async function getPublicEvent(slug: string) {
  const event = await EventModel.findOne({ slug: slug.toLowerCase(), status: "published" });
  if (!event) throw notFound("Event not found");
  return toEventView(event);
}

// --- Admin --------------------------------------------------------------------------------------------------------

export async function listEventsForAdmin(query: AdminEventsQuery) {
  const filter: QueryFilter<Event> = {};
  if (query.status) filter.status = query.status;
  if (query.q) filter.$or = [{ title: containsInsensitive(query.q) }, { venue: containsInsensitive(query.q) }];
  // Published: the home page's order (on now and upcoming soonest first, then ended most recent first).
  // Drafts: soonest first. Archive: most recent first.
  const at = now();
  const order =
    query.status === "archived"
      ? [{ $sort: { startsAt: -1 as const } }]
      : query.status === "draft"
        ? [{ $sort: { startsAt: 1 as const } }]
        : [
            {
              $addFields: {
                _ended: { $lt: ["$endsAt", at] },
                _order: {
                  $cond: [
                    { $lt: ["$endsAt", at] },
                    { $subtract: [0, { $toLong: "$startsAt" }] },
                    { $toLong: "$startsAt" },
                  ],
                },
              },
            },
            { $sort: { _ended: 1 as const, _order: 1 as const } },
          ];
  const [events, total, counts] = await Promise.all([
    EventModel.aggregate([
      { $match: filter },
      ...order,
      { $skip: (query.page - 1) * ADMIN_EVENTS_PAGE_SIZE },
      { $limit: ADMIN_EVENTS_PAGE_SIZE },
      { $project: { _ended: 0, _order: 0 } },
    ]).then((rows) => rows.map((row) => EventModel.hydrate(row))),
    EventModel.countDocuments(filter),
    EventModel.aggregate<{ _id: EventStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return {
    events: events.map(toEventView),
    total,
    page: query.page,
    pageSize: ADMIN_EVENTS_PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.count])) as Partial<Record<EventStatus, number>>,
  };
}

async function findEvent(id: string) {
  const event = Types.ObjectId.isValid(id) ? await EventModel.findById(id) : null;
  if (!event) throw notFound("Event not found");
  return event;
}

export const getEventForAdmin = async (id: string) => toEventView(await findEvent(id));

export async function createEvent(input: EventInput, publish: boolean) {
  assertOwnImages(input);
  const room = await resolveRoom(
    input.roomId,
    { startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) },
    null,
  );
  const event = await EventModel.create({
    ...toStored(input),
    ...room,
    slug: await uniqueSlug(input.title),
    status: publish ? "published" : "draft",
    publishedAt: publish ? now() : null,
  });
  if (event.roomId) await recommendationTriggers.scheduleChanged({ kind: "event", id: event._id });
  return toEventView(event);
}

export async function updateEvent(id: string, input: UpdateEventInput) {
  assertOwnImages(input);
  const event = await findEvent(id);
  const before = { roomId: event.roomId ? String(event.roomId) : null, startsAt: event.startsAt, endsAt: event.endsAt };
  event.set(toStored(input));
  if (event.endsAt < event.startsAt)
    throw validationFailed([{ path: "endsAt", msg: "The event must end after it starts" }]);
  const roomId = input.roomId !== undefined ? input.roomId : before.roomId;
  const moved =
    roomId !== before.roomId ||
    event.startsAt.getTime() !== before.startsAt.getTime() ||
    event.endsAt.getTime() !== before.endsAt.getTime();
  if (moved) event.set(await resolveRoom(roomId, { startsAt: event.startsAt, endsAt: event.endsAt }, event._id));
  await event.save();
  if (moved) await recommendationTriggers.scheduleChanged({ kind: "event", id: event._id });
  return toEventView(event);
}

// Moves an event to another room (a recommendation the admin accepted). Same checks as choosing the room by hand.
export async function moveEventToRoom(id: Types.ObjectId | string, roomId: string) {
  const event = await findEvent(String(id));
  const oldRoomName = event.roomName;
  event.set(await resolveRoom(roomId, { startsAt: event.startsAt, endsAt: event.endsAt }, event._id));
  // A venue that only repeated the old room's name would now be wrong.
  if (event.venue && event.venue === oldRoomName) event.venue = "";
  await event.save();
  return event;
}

// Draft ↔ published ↔ archived. Archived events leave the home page but stay for the admin (and can come back).
// Deleting is permanent (archiving keeps the event out of sight but on record). Recommendations about the event go too,
// and open tickets are looked at again, since the room it held is now free.
export async function deleteEvent(id: string) {
  const event = await findEvent(id);
  await event.deleteOne();
  await RecommendationModel.deleteMany({ "subject.kind": "event", "subject.id": event._id });
  if (event.roomId) await recommendationTriggers.scheduleChanged({ kind: "event", id: event._id });
}

export async function setEventStatus(id: string, status: EventStatus) {
  const event = await findEvent(id);
  event.status = status;
  if (status === "published") {
    event.publishedAt ??= now();
    event.archivedAt = null;
  }
  if (status === "archived") event.archivedAt = now();
  await event.save();
  if (event.roomId) await recommendationTriggers.scheduleChanged({ kind: "event", id: event._id });
  return toEventView(event);
}
