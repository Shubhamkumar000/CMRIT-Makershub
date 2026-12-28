import {
  EVENT_IMPORTANCE,
  FAULT_TYPE_INFO,
  formatTime12h,
  makerspaceInstant,
  makerspaceTime,
  MACHINE_USE_IMPORTANCE,
  PURPOSE_IMPORTANCE,
  RECOMMENDATION_HORIZON_HOURS,
  ROOM_EQUIPMENT_TYPES,
  type BookingPurpose,
  type FaultType,
  type RejectedOption,
  type RoomEquipmentType,
  type Severity,
} from "@makershub/shared";
import { Types } from "mongoose";
import { BookingModel, slotsOf, type BookingDocument } from "../bookings/booking.model.js";
import { SlotClaimModel } from "../bookings/slot-claim.model.js";
import { EventModel, type EventDocument } from "../events/event.model.js";
import { bookableCapacity, InventoryModel, type ItemDocument } from "../inventory/inventory.model.js";
import { withAncestors, withDescendants } from "../inventory/inventory.service.js";
import { TicketModel, type TicketDocument } from "../tickets/ticket.model.js";
import type { Candidate } from "./engine/decide.js";

// Which bookings and events a fault puts at risk, and where each could go instead (the research model's hard room
// constraints: active, free for the whole booking, big enough, equipped, and not faulty itself).

const HOUR = 3_600_000;
const MAX_REJECTED = 15;

export type Subject = {
  kind: "booking" | "event";
  id: Types.ObjectId;
  title: string;
  itemId: Types.ObjectId;
  itemName: string;
  isRoom: boolean;
  startsAt: Date;
  endsAt: Date;
  purpose: BookingPurpose | "event" | "machine_use";
  attendees: number;
  importance: number;
  // Equipment the booking depends on (a machine booking depends on the machine).
  needs: FaultType[];
  ownerName: string;
  ownerUserId: Types.ObjectId | null;
  reference: string;
  // Bookings: the slot starts (claims) it holds.
  slotStarts: Date[];
  // The category of a machine (other units of it are where a machine booking can move).
  category: string;
};

export type Fault = { type: FaultType; severity: Severity };

const timeRange = (a: Date, b: Date) => `${formatTime12h(makerspaceTime(a))}–${formatTime12h(makerspaceTime(b))}`;

// --- Subjects ---------------------------------------------------------------------------------------------------------

export async function bookingSubject(booking: BookingDocument, item?: ItemDocument | null): Promise<Subject | null> {
  if (!booking.item.id || !booking.startsAt || !booking.endsAt || !booking.date) return null;
  const thing = item ?? (await InventoryModel.findById(booking.item.id));
  if (!thing) return null;
  const isRoom = thing.kind === "room";
  const purpose = isRoom ? ((booking.purpose ?? "other") as BookingPurpose) : "machine_use";
  return {
    kind: "booking",
    id: booking._id,
    title: isRoom ? `${booking.item.name} booking` : `${booking.item.name} booking`,
    itemId: thing._id,
    itemName: booking.item.name,
    isRoom,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    purpose,
    attendees: isRoom ? Math.max(1, booking.attendees ?? 1) : 1,
    importance: isRoom ? PURPOSE_IMPORTANCE[purpose as BookingPurpose] : MACHINE_USE_IMPORTANCE,
    needs: isRoom ? ((booking.needs ?? []) as FaultType[]) : [(thing.equipmentType ?? "MACHINE") as FaultType],
    ownerName: booking.customer.name,
    ownerUserId: booking.userId ?? null,
    reference: booking.invoiceNumber,
    slotStarts: slotsOf(booking).map((slot) => makerspaceInstant(booking.date!, slot.start)),
    category: thing.category,
  };
}

export async function eventSubject(event: EventDocument, room?: ItemDocument | null): Promise<Subject | null> {
  if (!event.roomId) return null;
  const place = room ?? (await InventoryModel.findById(event.roomId));
  if (!place) return null;
  // An event is assumed to use the room's presentation equipment (projector, screen, sound, video call); other
  // equipment (computers, Wi-Fi) isn't required of a room it moves to.
  const presentation: RoomEquipmentType[] = ["PROJECTOR", "DISPLAY", "AUDIO", "VIDEO_CONFERENCE"];
  const needs = [...(await roomEquipment(place._id))].filter((t) => presentation.includes(t));
  return {
    kind: "event",
    id: event._id,
    title: event.title,
    itemId: place._id,
    itemName: place.name,
    isRoom: true,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    purpose: "event",
    attendees: Math.max(1, event.expectedAttendance ?? place.seats ?? 20),
    importance: EVENT_IMPORTANCE,
    needs: [...needs],
    ownerName: event.contactName || "MakerSpace event",
    ownerUserId: null,
    reference: event.slug,
    slotStarts: [],
    category: place.category,
  };
}

// --- Faults and equipment -----------------------------------------------------------------------------------------

// Kinds of room equipment inside a room, optionally leaving out items that are themselves faulty.
async function roomEquipment(roomId: Types.ObjectId, faulty: ReadonlySet<string> = new Set()) {
  const inside = await InventoryModel.find({ parentId: roomId, status: "active", kind: { $ne: "room" } })
    .select("equipmentType")
    .lean();
  return new Set(
    inside
      .filter((i) => !faulty.has(String(i._id)))
      .map((i) => i.equipmentType as RoomEquipmentType)
      .filter((t) => (ROOM_EQUIPMENT_TYPES as readonly string[]).includes(t)),
  );
}

// Items out of action because of open faults that are more than minor: the faulty items themselves, and rooms with
// a room-wide fault (lights, AC, power, ...) reported on the room or on something in it.
async function faultyItems(): Promise<{ items: Set<string>; rooms: Map<string, string> }> {
  const tickets = await TicketModel.find({
    status: { $in: ["open", "in-progress"] },
    severity: { $in: ["major", "unusable"] },
    "item.id": { $ne: null },
  })
    .select("item.id faultType reference")
    .lean();
  const items = new Set<string>();
  const rooms = new Map<string, string>();
  const things = await InventoryModel.find({ _id: { $in: tickets.map((t) => t.item!.id) } })
    .select("kind parentId")
    .lean();
  const byId = new Map(things.map((t) => [String(t._id), t]));
  for (const ticket of tickets) {
    const id = String(ticket.item!.id);
    items.add(id);
    const thing = byId.get(id);
    if (FAULT_TYPE_INFO[(ticket.faultType ?? "OTHER") as FaultType].scope === "room" && thing) {
      const roomId = thing.kind === "room" ? id : thing.parentId ? String(thing.parentId) : null;
      if (roomId) rooms.set(roomId, ticket.reference);
    }
  }
  return { items, rooms };
}

// The floor of the room an item is in (the item itself if it's a room).
async function floorOf(itemId: Types.ObjectId): Promise<number | null> {
  for (const { _id } of await withAncestors(itemId)) {
    const thing = await InventoryModel.findById(_id).select("kind floor").lean();
    if (thing?.kind === "room") return thing.floor ?? null;
  }
  return null;
}

// --- Bookings at risk -----------------------------------------------------------------------------------------------

// The bookings (upcoming, within the horizon) and events a fault puts at risk:
//  * bookings of the faulty item itself (for an item with several units, only those the remaining units can't take);
//  * bookings of the room it sits in, if the fault is room-wide (AC, lights, ...) or the booking needs the broken
//    equipment (a projector fault matters to a booking that asked for a projector);
//  * bookings of things inside a faulty room, if the fault stops them (a power cut stops every machine), or the room
//    can't be used at all;
//  * events held in the room, on the same rules (an event is assumed to use the room's equipment).
export async function subjectsAtRisk(ticket: TicketDocument, at: Date): Promise<Subject[]> {
  if (!ticket.item?.id) return [];
  const faultItem = await InventoryModel.findById(ticket.item.id);
  if (!faultItem) return [];
  const fault: Fault = {
    type: (ticket.faultType ?? "OTHER") as FaultType,
    severity: (ticket.severity ?? "major") as Severity,
  };
  const info = FAULT_TYPE_INFO[fault.type];
  const ancestors = (await withAncestors(faultItem._id)).slice(1).map((a) => a._id);
  const descendants = (await withDescendants(faultItem._id)).map((d) => d._id);
  const horizon = new Date(at.getTime() + RECOMMENDATION_HORIZON_HOURS * HOUR);
  const window = { startsAt: { $gt: at, $lte: horizon } };

  const items = await InventoryModel.find({ _id: { $in: [faultItem._id, ...ancestors, ...descendants] } });
  const itemById = new Map(items.map((i) => [String(i._id), i]));
  const ancestorIds = new Set(ancestors.map(String));
  const descendantIds = new Set(descendants.map(String));
  const roomUnusable = faultItem.kind === "room" && fault.severity === "unusable";

  const bookings = await BookingModel.find({
    status: "confirmed",
    "item.id": { $in: [faultItem._id, ...ancestors, ...descendants] },
    ...window,
  }).sort({ startsAt: 1 });

  const subjects: Subject[] = [];
  for (const booking of bookings) {
    const id = String(booking.item.id);
    const item = itemById.get(id);
    if (!item) continue;
    let affected = false;
    if (id === String(faultItem._id)) {
      affected = await overflowsRemainingUnits(booking, faultItem);
    } else if (ancestorIds.has(id)) {
      affected = info.scope === "room" || (booking.needs ?? []).includes(fault.type as RoomEquipmentType);
    } else if (descendantIds.has(id)) {
      affected = info.disables.includes((item.equipmentType ?? "OTHER") as FaultType) || roomUnusable;
    }
    if (!affected) continue;
    const subject = await bookingSubject(booking, item);
    if (subject) subjects.push(subject);
  }

  const roomIds = [faultItem, ...ancestors.map((a) => itemById.get(String(a)))].filter(
    (r): r is ItemDocument => Boolean(r) && r!.kind === "room",
  );
  const events = await EventModel.find({
    roomId: { $in: roomIds.map((r) => r._id) },
    status: { $ne: "archived" },
    ...window,
  });
  for (const event of events) {
    const isFaultRoom = String(event.roomId) === String(faultItem._id);
    const affected =
      isFaultRoom || info.scope === "room" || (ROOM_EQUIPMENT_TYPES as readonly string[]).includes(fault.type);
    if (!affected) continue;
    const subject = await eventSubject(event, itemById.get(String(event.roomId)));
    if (subject) subjects.push(subject);
  }
  return subjects;
}

// An item with several units: one is broken, so in each slot the bookings made last beyond the remaining units are
// the ones at risk.
async function overflowsRemainingUnits(booking: BookingDocument, item: ItemDocument): Promise<boolean> {
  const capacity = bookableCapacity(item);
  if (capacity <= 1) return true;
  const working = capacity - 1;
  const starts = slotsOf(booking).map((slot) => makerspaceInstant(booking.date!, slot.start));
  for (const slotStart of starts) {
    const claims = await SlotClaimModel.find({ itemId: item._id, slotStart }).select("bookingId").lean();
    const ordered = await BookingModel.find({ _id: { $in: claims.map((c) => c.bookingId) } })
      .select("_id createdAt")
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    const position = ordered.findIndex((b) => b._id.equals(booking._id));
    if (position >= working) return true;
  }
  return false;
}

// Bookings and events that an open fault could touch, for "a new booking sits on a faulty thing": the open tickets
// on the item, the rooms around it, or things inside it.
export async function openTicketsTouching(itemId: Types.ObjectId) {
  const related = [...(await withAncestors(itemId)), ...(await withDescendants(itemId))].map((i) => i._id);
  return TicketModel.find({ "item.id": { $in: related }, status: { $in: ["open", "in-progress"] } }).select("_id");
}

// --- Where it could go instead ----------------------------------------------------------------------------------------

export type CandidateSearch = { candidates: Candidate[]; rejected: RejectedOption[]; faultFloor: number | null };

export async function findCandidates(subject: Subject, faultRoot: Types.ObjectId): Promise<CandidateSearch> {
  const { items: faultyThings, rooms: faultyRooms } = await faultyItems();
  const blocked = new Set([String(subject.itemId), ...(await withAncestors(faultRoot)).map((a) => String(a._id))]);
  const faultFloor = await floorOf(subject.itemId);
  return subject.isRoom
    ? findRooms(subject, blocked, faultyThings, faultyRooms, faultFloor)
    : findMachines(subject, blocked, faultyThings, faultyRooms, faultFloor);
}

// Free units of an item in each of a booking's slots; returns the busy slot times.
async function busySlots(item: ItemDocument, slotStarts: Date[]): Promise<string[]> {
  const capacity = bookableCapacity(item);
  const claims = await SlotClaimModel.aggregate<{ _id: Date; count: number }>([
    { $match: { itemId: item._id, slotStart: { $in: slotStarts } } },
    { $group: { _id: "$slotStart", count: { $sum: 1 } } },
  ]);
  const taken = new Map(claims.map((c) => [c._id.getTime(), c.count]));
  return slotStarts
    .filter((s) => (taken.get(s.getTime()) ?? 0) >= capacity)
    .map((s) => timeRange(s, new Date(s.getTime() + HOUR)));
}

async function eventsHolding(
  roomIds: Types.ObjectId[],
  startsAt: Date,
  endsAt: Date,
  exceptEvent: Types.ObjectId | null,
) {
  const events = await EventModel.find({
    roomId: { $in: roomIds },
    status: { $ne: "archived" },
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
    ...(exceptEvent ? { _id: { $ne: exceptEvent } } : {}),
  })
    .select("roomId title")
    .lean();
  return new Map(events.map((e) => [String(e.roomId), e.title]));
}

async function findRooms(
  subject: Subject,
  blocked: Set<string>,
  faultyThings: Set<string>,
  faultyRooms: Map<string, string>,
  faultFloor: number | null,
): Promise<CandidateSearch> {
  const rooms = (await InventoryModel.find({ kind: "room", status: "active" }).sort({ name: 1 })).filter(
    (r) => !blocked.has(String(r._id)),
  );
  const held = await eventsHolding(
    rooms.map((r) => r._id),
    subject.startsAt,
    subject.endsAt,
    subject.kind === "event" ? subject.id : null,
  );
  // An event needs the room free of members' bookings for its whole time.
  const bookedDuringEvent =
    subject.kind === "event"
      ? new Set(
          (
            await BookingModel.find({
              "item.id": { $in: rooms.map((r) => r._id) },
              status: "confirmed",
              startsAt: { $lt: subject.endsAt },
              endsAt: { $gt: subject.startsAt },
            })
              .select("item.id")
              .lean()
          ).map((b) => String(b.item.id)),
        )
      : new Set<string>();

  const candidates: Candidate[] = [];
  const rejected: RejectedOption[] = [];
  for (const room of rooms) {
    const reasons: string[] = [];
    const id = String(room._id);
    if (faultyThings.has(id) || faultyRooms.has(id))
      reasons.push(`has an open fault (${faultyRooms.get(id) ?? "reported"})`);
    if (!room.seats) reasons.push("seats not set");
    else if (room.seats < subject.attendees) reasons.push(`only ${room.seats} seats for ${subject.attendees} people`);
    const has = await roomEquipment(room._id, faultyThings);
    const missing = subject.needs.filter((n) => !has.has(n as RoomEquipmentType));
    if (missing.length > 0) {
      reasons.push(`no working ${missing.map((m) => FAULT_TYPE_INFO[m].label.toLowerCase()).join(" or ")}`);
    }
    if (held.has(id)) reasons.push(`reserved for "${held.get(id)}"`);
    if (subject.kind === "booking") {
      if (!room.bookable || bookableCapacity(room) === 0) reasons.push("not open for member bookings");
      else {
        const busy = await busySlots(room, subject.slotStarts);
        if (busy.length > 0) reasons.push(`booked ${busy.join(", ")}`);
      }
    } else if (bookedDuringEvent.has(id)) {
      reasons.push("booked by members during the event");
    }
    if (reasons.length === 0)
      candidates.push({ id, name: room.name, seats: room.seats ?? null, floor: room.floor ?? null });
    else rejected.push({ id, name: room.name, reasons });
  }
  return { candidates, rejected: rejected.slice(0, MAX_REJECTED), faultFloor };
}

async function findMachines(
  subject: Subject,
  blocked: Set<string>,
  faultyThings: Set<string>,
  faultyRooms: Map<string, string>,
  faultFloor: number | null,
): Promise<CandidateSearch> {
  const category = subject.category.trim();
  const machines = (
    await InventoryModel.find({
      status: "active",
      bookable: true,
      kind: { $ne: "room" },
      category: { $regex: `^${category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    }).sort({ name: 1 })
  ).filter((m) => !blocked.has(String(m._id)));

  const candidates: Candidate[] = [];
  const rejected: RejectedOption[] = [];
  for (const machine of machines) {
    const reasons: string[] = [];
    const id = String(machine._id);
    if (faultyThings.has(id)) reasons.push("has an open fault");
    const room = machine.parentId ? String(machine.parentId) : null;
    if (room && faultyRooms.has(room)) reasons.push(`its room has an open fault (${faultyRooms.get(room)})`);
    if (bookableCapacity(machine) === 0) reasons.push("out of service");
    else {
      const busy = await busySlots(machine, subject.slotStarts);
      if (busy.length > 0) reasons.push(`booked ${busy.join(", ")}`);
    }
    const floor = await floorOf(machine._id);
    if (reasons.length === 0) candidates.push({ id, name: machine.name, seats: null, floor });
    else rejected.push({ id, name: machine.name, reasons });
  }
  return { candidates, rejected: rejected.slice(0, MAX_REJECTED), faultFloor };
}

export const asObjectId = (id: string) => new Types.ObjectId(id);
