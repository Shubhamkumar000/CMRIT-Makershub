import {
  addDays,
  ADMIN_BOOKINGS_PAGE_SIZE,
  bookingWindowError,
  canMemberCancel,
  closedReason,
  DAILY_SLOTS,
  describeBookingTime,
  formatTime12h,
  isOfferEligible,
  makerspaceDateKey,
  makerspaceInstant,
  makerspaceTime,
  priceBooking,
  resolveSlotSelection,
  type AdminBookingsQuery,
  type BookingQuote,
  type BookingState,
  type BookingView,
  type CancelBookingInput,
  type CreateBookingInput,
  type DayAvailability,
  type UpdatePaymentInput,
  FAULT_TYPE_INFO,
  ROOM_EQUIPMENT_TYPES,
  type BookingPurpose,
  type RoomEquipmentType,
} from "@makershub/shared";
import { Types, type ClientSession, type QueryFilter } from "mongoose";
import { isDuplicateKeyError, runInTransaction } from "../../db/transaction.js";
import { now } from "../../lib/clock.js";
import { conflict, forbidden, notFound, validationFailed } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import { nextSequence, padNumber } from "../../lib/sequence.js";
import { bookableCapacity, InventoryModel, type ItemDocument } from "../inventory/inventory.model.js";
import { EventModel } from "../events/event.model.js";
import * as notifications from "../notifications/notification.service.js";
import * as recommendationTriggers from "../recommendations/triggers.js";
import { openIssuesFor } from "../tickets/open-issues.js";
import { getBookingSettings } from "../settings/settings.service.js";
import { isAdmin, type UserDocument } from "../users/user.model.js";
import { BookingModel, slotsOf, type Booking, type BookingDocument } from "./booking.model.js";
import { SlotClaimModel } from "./slot-claim.model.js";

// A concurrent booking can take the unit this request picked between its read and its write. The unique index
// rejects the second write; the request then starts over with fresh data. A handful of rounds is plenty, because
// each lost round means someone else's booking succeeded.
const MAX_BOOKING_ATTEMPTS = 5;

const timeOf = (instant: Date) => formatTime12h(makerspaceTime(instant));

// --- Planning: every rule that does not depend on other people's bookings ----------------------------------------

type RoomFields = { purpose: BookingPurpose | null; attendees: number | null; needs: RoomEquipmentType[] };

type BookingPlan = {
  item: ItemDocument;
  room: RoomFields;
  date: string;
  selection: Extract<ReturnType<typeof resolveSlotSelection>, { ok: true }>;
  price: ReturnType<typeof priceBooking>;
  offerEligible: boolean;
};

async function loadBookableItem(itemId: string, session?: ClientSession) {
  const item = Types.ObjectId.isValid(itemId) ? await InventoryModel.findById(itemId).session(session ?? null) : null;
  if (!item || item.status !== "active" || !item.bookable) throw notFound("This item is not available for booking");
  return item;
}

async function planBooking(user: UserDocument, input: CreateBookingInput): Promise<BookingPlan> {
  const selection = resolveSlotSelection(input.date, input.slots);
  if (!selection.ok) throw validationFailed([{ path: "slots", msg: selection.error }]);

  const settings = await getBookingSettings();
  const closed = closedReason(input.date, settings);
  if (closed) throw validationFailed([{ path: "date", msg: closed }]);

  const windowError = bookingWindowError(selection.startsAt, now());
  if (windowError) throw validationFailed([{ path: "slots", msg: windowError }]);

  const item = await loadBookableItem(input.itemId);
  if (bookableCapacity(item) === 0) throw conflict(`${item.name} is out of service at the moment`);

  const room = await roomFieldsFor(item, input);

  const offerEligible = isOfferEligible(user);
  if (input.applyOffer && !offerEligible) throw forbidden("The CMRIT offer is for CMRIT students and faculty");

  // The price is always computed here, from the item's price and the admin's discount. Nothing the browser sends
  // about money is used.
  const price = priceBooking({
    pricePerHour: item.pricePerHour ?? 0,
    hours: selection.hours,
    discountPercent: settings.cmritDiscountPercent,
    applyOffer: input.applyOffer,
  });
  return { item, room, date: input.date, selection, price, offerEligible };
}

// The kinds of equipment placed inside a room (what a booking of the room can ask for).
export async function roomEquipmentOf(roomId: Types.ObjectId): Promise<Set<RoomEquipmentType>> {
  const inside = await InventoryModel.find({ parentId: roomId, status: "active", kind: { $ne: "room" } })
    .select("equipmentType")
    .lean();
  return new Set(
    inside
      .map((i) => i.equipmentType as RoomEquipmentType)
      .filter((t) => (ROOM_EQUIPMENT_TYPES as readonly string[]).includes(t)),
  );
}

// A room booking says what it's for, how many people and what they need; other bookings say nothing.
async function roomFieldsFor(item: ItemDocument, input: CreateBookingInput): Promise<RoomFields> {
  if (item.kind !== "room") return { purpose: null, attendees: null, needs: [] };
  const errors: Array<{ path: string; msg: string }> = [];
  if (!input.purpose) errors.push({ path: "purpose", msg: "Say what the room is for" });
  if (!input.attendees) errors.push({ path: "attendees", msg: "Say how many people are coming" });
  else if (item.seats && input.attendees > item.seats) {
    errors.push({ path: "attendees", msg: `${item.name} seats ${item.seats}. Choose a bigger room.` });
  }
  const has = await roomEquipmentOf(item._id);
  const missing = input.needs.filter((need) => !has.has(need));
  if (missing.length > 0) {
    errors.push({
      path: "needs",
      msg: `${item.name} has no ${missing.map((m) => FAULT_TYPE_INFO[m].label.toLowerCase()).join(" or ")}`,
    });
  }
  if (errors.length > 0) throw validationFailed(errors);
  return { purpose: input.purpose, attendees: input.attendees, needs: [...new Set(input.needs)] };
}

// A MakerSpace event holding a room at this time, if any (members can't book it then).
async function eventHolding(roomId: Types.ObjectId, startsAt: Date, endsAt: Date, session?: ClientSession) {
  return EventModel.findOne({
    roomId,
    status: { $ne: "archived" },
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
  })
    .select("title startsAt endsAt")
    .session(session ?? null);
}

export async function quoteBooking(user: UserDocument, input: CreateBookingInput): Promise<BookingQuote> {
  const plan = await planBooking(user, input);
  return {
    item: { id: String(plan.item._id), name: plan.item.name },
    date: plan.date,
    slots: plan.selection.slots.map(({ start, end }) => ({ start, end })),
    startsAt: plan.selection.startsAt.toISOString(),
    endsAt: plan.selection.endsAt.toISOString(),
    offerEligible: plan.offerEligible,
    price: plan.price,
  };
}

// --- Claiming: the part that races with other people's bookings, run in one transaction ---------------------------

async function claimAndInsert(user: UserDocument, plan: BookingPlan, session: ClientSession) {
  // Re-read the item inside the transaction so a capacity change by the admin is respected.
  const item = await loadBookableItem(String(plan.item._id), session);
  const capacity = bookableCapacity(item);
  if (capacity === 0) throw conflict(`${item.name} is out of service at the moment`);

  const slotStarts = plan.selection.slots.map((slot) => slot.startsAt);

  const event = await eventHolding(item._id, plan.selection.startsAt, plan.selection.endsAt, session);
  if (event) throw conflict(`${item.name} is reserved for "${event.title}" at that time. Pick another time or room.`);

  const ownClash = await SlotClaimModel.findOne({ userId: user._id, slotStart: { $in: slotStarts } })
    .session(session)
    .lean();
  if (ownClash) {
    throw conflict(
      `You already have a booking at ${timeOf(ownClash.slotStart)} that day. You can hold one booking per time slot.`,
    );
  }

  const existing = await SlotClaimModel.find({ itemId: item._id, slotStart: { $in: slotStarts } })
    .select("slotStart unit")
    .session(session)
    .lean();

  // For each slot, take the lowest free unit below the capacity. Two requests that read the same claims pick the
  // same unit, so the unique index lets exactly one of them through.
  const units = slotStarts.map((slotStart) => {
    const used = new Set(
      existing.filter((claim) => claim.slotStart.getTime() === slotStart.getTime()).map((c) => c.unit),
    );
    if (used.size >= capacity)
      throw conflict(`${item.name} is fully booked at ${timeOf(slotStart)}. Pick another slot.`);
    let unit = 0;
    while (used.has(unit)) unit += 1;
    return { slotStart, unit };
  });

  const year = makerspaceDateKey(now()).slice(0, 4);
  const invoiceNumber = `MH-${year}-${padNumber(await nextSequence(`invoice-${year}`, session), 5)}`;

  const [booking] = await BookingModel.create(
    [
      {
        invoiceNumber,
        userId: user._id,
        item: { id: item._id, name: item.name, category: item.category, location: item.location ?? "" },
        date: plan.date,
        slots: plan.selection.slots.map(({ start, end }) => ({ start, end })),
        startsAt: plan.selection.startsAt,
        endsAt: plan.selection.endsAt,
        customer: {
          name: user.name,
          email: user.email,
          phone: user.phone ?? "",
          accountType: user.accountType ?? null,
          usn: user.usn ?? null,
          department: user.department ?? null,
          institution: user.institution ?? null,
        },
        price: plan.price,
        ...plan.room,
      },
    ],
    { session },
  );

  await SlotClaimModel.insertMany(
    units.map(({ slotStart, unit }) => ({
      itemId: item._id,
      slotStart,
      unit,
      bookingId: booking!._id,
      userId: user._id,
    })),
    { session },
  );
  return booking!;
}

export async function createBooking(user: UserDocument, input: CreateBookingInput): Promise<BookingView> {
  const plan = await planBooking(user, input);

  for (let attempt = 1; attempt <= MAX_BOOKING_ATTEMPTS; attempt += 1) {
    try {
      const booking = await runInTransaction((session) => claimAndInsert(user, plan, session));
      await notifications.notifyAdmins({
        type: "booking_created",
        title: `New booking: ${booking.item.name}`,
        body: `${booking.customer.name} · ${describeBookingTime(booking.date!, slotsOf(booking))} · ${booking.invoiceNumber}`,
        link: "/admin/bookings",
      });
      // If what was booked already has an open fault, the admin gets a recommendation for this booking too.
      await recommendationTriggers.scheduleChanged({ kind: "booking", id: booking._id });
      const issues = booking.item.id ? await openIssuesFor([booking.item.id]) : new Map();
      return toBookingView(booking, {
        viewerIsOwner: true,
        openIssue: booking.item.id ? (issues.get(String(booking.item.id)) ?? null) : null,
      });
    } catch (error) {
      // The same person booking twice at once (two tabs, a double click): one wins, the other is told why.
      if (isDuplicateKeyError(error, "userId")) {
        throw conflict(
          "You already have a booking in one of these time slots. You can hold one booking per time slot.",
        );
      }
      // Someone else took the unit first: start over and pick again (or find the slot full).
      if (isDuplicateKeyError(error, "unit")) continue;
      throw error;
    }
  }
  throw conflict("Those slots are in high demand right now. Please try again.");
}

// --- Moving (by the MakerSpace team, e.g. away from a faulty room) ----------------------------------------------------

// Moves an upcoming booking, with all its slots, to another bookable item (another room or another unit of the same
// kind of machine). Its claims move in one transaction, so the target can never be overbooked and the old slots free
// up at once. The price is kept: a move made by the MakerSpace never costs the member more.
export async function moveBooking(bookingId: Types.ObjectId | string, targetId: string, reason: string) {
  for (let attempt = 1; attempt <= MAX_BOOKING_ATTEMPTS; attempt += 1) {
    try {
      return await runInTransaction(async (session) => {
        const booking = await BookingModel.findOne({ _id: bookingId, status: "confirmed" }).session(session);
        if (!booking || !booking.startsAt || !booking.endsAt || !booking.date || !booking.userId) {
          throw conflict("This booking can no longer be moved");
        }
        if (booking.startsAt <= now()) throw conflict("This booking has already started");
        const target = await loadBookableItem(targetId, session);
        if (booking.item.id?.equals(target._id)) throw conflict(`The booking is already for ${target.name}`);
        const capacity = bookableCapacity(target);
        if (capacity === 0) throw conflict(`${target.name} is out of service at the moment`);
        const event = await eventHolding(target._id, booking.startsAt, booking.endsAt, session);
        if (event) throw conflict(`${target.name} is reserved for "${event.title}" at that time`);

        const slotStarts = slotsOf(booking).map((slot) => makerspaceInstant(booking.date!, slot.start));
        const existing = await SlotClaimModel.find({ itemId: target._id, slotStart: { $in: slotStarts } })
          .select("slotStart unit")
          .session(session)
          .lean();
        const units = slotStarts.map((slotStart) => {
          const used = new Set(
            existing.filter((claim) => claim.slotStart.getTime() === slotStart.getTime()).map((c) => c.unit),
          );
          if (used.size >= capacity) throw conflict(`${target.name} is no longer free at ${timeOf(slotStart)}`);
          let unit = 0;
          while (used.has(unit)) unit += 1;
          return { slotStart, unit };
        });

        await SlotClaimModel.deleteMany({ bookingId: booking._id }, { session });
        await SlotClaimModel.insertMany(
          units.map(({ slotStart, unit }) => ({
            itemId: target._id,
            slotStart,
            unit,
            bookingId: booking._id,
            userId: booking.userId,
          })),
          { session },
        );
        booking.moves.push({
          at: now(),
          fromItemId: booking.item.id ?? null,
          fromName: booking.item.name,
          toItemId: target._id,
          toName: target.name,
          reason,
        });
        booking.item = {
          id: target._id,
          name: target.name,
          category: target.category,
          location: target.location ?? "",
        };
        await booking.save({ session });
        return booking;
      });
    } catch (error) {
      if (isDuplicateKeyError(error, "unit")) continue;
      throw error;
    }
  }
  throw conflict("That room or machine is in high demand right now. Please try again.");
}

// --- Cancelling -----------------------------------------------------------------------------------------------------

export async function cancelBooking(actor: UserDocument, id: string, input: CancelBookingInput): Promise<BookingView> {
  const byAdmin = isAdmin(actor);
  const booking = await findVisibleBooking(actor, id);
  if (booking.status === "cancelled") throw conflict("This booking is already cancelled");

  const at = now();
  if (!byAdmin) {
    if (booking.legacy || !booking.startsAt) throw conflict("This booking cannot be cancelled online");
    if (!canMemberCancel(booking.startsAt, at)) {
      throw conflict("Bookings can be cancelled up to 1 hour before they start. Please contact the MakerSpace team.");
    }
  } else if (booking.endsAt && booking.endsAt <= at) {
    throw conflict("This booking has already ended");
  }

  const cancelled = await runInTransaction(async (session) => {
    const updated = await BookingModel.findOneAndUpdate(
      { _id: booking._id, status: "confirmed" },
      {
        $set: {
          status: "cancelled",
          cancellation: { at, by: byAdmin ? "admin" : "member", byUserId: actor._id, reason: input.reason ?? "" },
        },
      },
      { returnDocument: "after", session },
    );
    if (!updated) throw conflict("This booking is already cancelled");
    // Frees the slots for others straight away.
    await SlotClaimModel.deleteMany({ bookingId: booking._id }, { session });
    return updated;
  });

  // The slots are free again: recommendations that had no room may now have one.
  await recommendationTriggers.scheduleChanged({ kind: "booking", id: cancelled._id });

  const when = cancelled.date ? describeBookingTime(cancelled.date, slotsOf(cancelled)) : cancelled.invoiceNumber;
  if (byAdmin && cancelled.userId) {
    await notifications.notifyUser(cancelled.userId, {
      type: "booking_cancelled",
      title: `Your booking for ${cancelled.item.name} was cancelled`,
      body: `${when}${input.reason ? ` · Reason: ${input.reason}` : ""}`,
      link: "/dashboard?tab=bookings",
    });
  } else if (!byAdmin) {
    await notifications.notifyAdmins({
      type: "booking_cancelled",
      title: `Booking cancelled: ${cancelled.item.name}`,
      body: `${cancelled.customer.name} · ${when} · ${cancelled.invoiceNumber}`,
      link: "/admin/bookings",
    });
  }
  return toBookingView(cancelled, { viewerIsOwner: !byAdmin });
}

// --- Reading --------------------------------------------------------------------------------------------------------

// Members see their own bookings only; to anyone else a booking does not exist.
async function findVisibleBooking(viewer: UserDocument, id: string) {
  const booking = Types.ObjectId.isValid(id) ? await BookingModel.findById(id) : null;
  if (!booking || (!isAdmin(viewer) && !booking.userId?.equals(viewer._id))) throw notFound("Booking not found");
  return booking;
}

export async function getBooking(viewer: UserDocument, id: string) {
  const booking = await findVisibleBooking(viewer, id);
  return toBookingView(booking, { viewerIsOwner: !isAdmin(viewer) });
}

export async function listBookingsForUser(user: UserDocument) {
  const bookings = await BookingModel.find({ userId: user._id }).sort({ startsAt: -1, createdAt: -1 }).limit(200);
  const at = now();
  const upcoming = bookings.filter((b) => b.status === "confirmed" && b.startsAt && b.startsAt > at && b.item.id);
  const issues = await openIssuesFor(upcoming.map((b) => b.item.id!));
  return bookings.map((booking) =>
    toBookingView(booking, {
      viewerIsOwner: true,
      openIssue: upcoming.includes(booking) ? (issues.get(String(booking.item.id)) ?? null) : null,
    }),
  );
}

const dayStart = (dateKey: string) => makerspaceInstant(dateKey, "00:00");

function stateFilter(state: BookingState, at: Date): QueryFilter<Booking> {
  switch (state) {
    case "cancelled":
      return { status: "cancelled" };
    case "upcoming":
      return { status: "confirmed", startsAt: { $gt: at } };
    case "in-progress":
      return { status: "confirmed", startsAt: { $lte: at }, endsAt: { $gt: at } };
    case "completed":
      return { status: "confirmed", $or: [{ endsAt: { $lte: at } }, { legacy: true }] };
  }
}

export async function listBookingsForAdmin(query: AdminBookingsQuery) {
  const at = now();
  const conditions: QueryFilter<Booking>[] = [];
  if (query.state) conditions.push(stateFilter(query.state, at));
  if (query.from) conditions.push({ startsAt: { $gte: dayStart(query.from) } });
  if (query.to) conditions.push({ startsAt: { $lt: dayStart(addDays(query.to, 1)) } });
  if (query.paymentStatus) conditions.push({ paymentStatus: query.paymentStatus });
  if (query.itemId) conditions.push({ "item.id": new Types.ObjectId(query.itemId) });
  if (query.q) {
    const pattern = containsInsensitive(query.q);
    conditions.push({
      $or: [
        { invoiceNumber: pattern },
        { "customer.name": pattern },
        { "customer.email": pattern },
        { "customer.phone": pattern },
        { "item.name": pattern },
      ],
    });
  }
  const filter = conditions.length > 0 ? { $and: conditions } : {};
  // Soonest first when looking ahead; most recent first otherwise.
  const ascending = query.state === "upcoming" || query.state === "in-progress";

  const [bookings, total] = await Promise.all([
    BookingModel.find(filter)
      .sort({ startsAt: ascending ? 1 : -1, createdAt: -1 })
      .skip((query.page - 1) * ADMIN_BOOKINGS_PAGE_SIZE)
      .limit(ADMIN_BOOKINGS_PAGE_SIZE),
    BookingModel.countDocuments(filter),
  ]);
  return {
    bookings: bookings.map((booking) => toBookingView(booking, { viewerIsOwner: false })),
    total,
    page: query.page,
    pageSize: ADMIN_BOOKINGS_PAGE_SIZE,
  };
}

export async function updatePayment(id: string, input: UpdatePaymentInput) {
  // A cancelled booking can't be paid for; money already taken is recorded as refunded.
  if (input.paymentStatus === "paid" && (await BookingModel.exists({ _id: id, status: "cancelled" }))) {
    throw conflict("This booking is cancelled. Record the payment as refunded instead.");
  }
  const booking = await BookingModel.findByIdAndUpdate(
    id,
    { $set: { paymentStatus: input.paymentStatus, paymentReference: input.paymentReference ?? "" } },
    { returnDocument: "after" },
  );
  if (!booking) throw notFound("Booking not found");
  return toBookingView(booking, { viewerIsOwner: false });
}

// Free and booked units of an item in each slot of a day. `viewer` marks the slots they already hold (on any item).
export async function getDayAvailability(
  itemId: string,
  date: string,
  viewer: UserDocument | null,
): Promise<DayAvailability> {
  const item = await loadBookableItem(itemId);
  const settings = await getBookingSettings();
  const closed = closedReason(date, settings);
  const at = now();
  const capacity = bookableCapacity(item);

  const slots = DAILY_SLOTS.map((slot) => ({ ...slot, startsAt: makerspaceInstant(date, slot.start) }));
  const instants = slots.map((slot) => slot.startsAt);

  const dayEvents = await EventModel.find({
    roomId: item._id,
    status: { $ne: "archived" },
    startsAt: { $lt: makerspaceInstant(addDays(date, 1), "00:00") },
    endsAt: { $gt: makerspaceInstant(date, "00:00") },
  })
    .select("title startsAt endsAt")
    .lean();
  const reservedAt = (startsAt: Date) => {
    const end = new Date(startsAt.getTime() + 60 * 60 * 1000);
    return dayEvents.find((e) => e.startsAt < end && e.endsAt > startsAt)?.title ?? null;
  };

  const [counts, mine] = await Promise.all([
    SlotClaimModel.aggregate<{ _id: Date; count: number }>([
      { $match: { itemId: item._id, slotStart: { $in: instants } } },
      { $group: { _id: "$slotStart", count: { $sum: 1 } } },
    ]),
    viewer
      ? SlotClaimModel.find({ userId: viewer._id, slotStart: { $in: instants } })
          .select("slotStart itemId")
          .lean()
      : Promise.resolve([]),
  ]);
  const booked = new Map(counts.map((row) => [row._id.getTime(), row.count]));
  const held = new Map(mine.map((claim) => [claim.slotStart.getTime(), claim.itemId]));
  const otherIds = mine.filter((claim) => !claim.itemId.equals(item._id)).map((claim) => claim.itemId);
  const otherNames = new Map(
    otherIds.length
      ? (
          await InventoryModel.find({ _id: { $in: otherIds } })
            .select("name")
            .lean()
        ).map((other) => [String(other._id), other.name])
      : [],
  );

  return {
    itemId: String(item._id),
    date,
    closedReason: closed,
    slots: slots.map((slot) => {
      const taken = booked.get(slot.startsAt.getTime()) ?? 0;
      return {
        start: slot.start,
        end: slot.end,
        startsAt: slot.startsAt.toISOString(),
        capacity,
        booked: taken,
        free: Math.max(0, capacity - taken),
        open: !closed && bookingWindowError(slot.startsAt, at) === null && !reservedAt(slot.startsAt),
        reservedFor: reservedAt(slot.startsAt),
        mine: held.has(slot.startsAt.getTime()),
        mineElsewhere: (() => {
          const heldItem = held.get(slot.startsAt.getTime());
          if (!heldItem || heldItem.equals(item._id)) return null;
          return otherNames.get(String(heldItem)) ?? "another item";
        })(),
      };
    }),
  };
}

// --- API shape ------------------------------------------------------------------------------------------------------

function stateOf(booking: BookingDocument, at: Date): BookingState {
  if (booking.status === "cancelled") return "cancelled";
  if (booking.legacy || !booking.startsAt || !booking.endsAt) return "completed";
  if (at < booking.startsAt) return "upcoming";
  if (at < booking.endsAt) return "in-progress";
  return "completed";
}

export function toBookingView(
  booking: BookingDocument,
  { viewerIsOwner, openIssue = null }: { viewerIsOwner: boolean; openIssue?: BookingView["openIssue"] },
): BookingView {
  const at = now();
  const state = stateOf(booking, at);
  return {
    id: String(booking._id),
    invoiceNumber: booking.invoiceNumber,
    item: {
      id: booking.item.id ? String(booking.item.id) : null,
      name: booking.item.name,
      category: booking.item.category ?? "",
      location: booking.item.location ?? "",
    },
    date: booking.date ?? null,
    slots: slotsOf(booking),
    startsAt: booking.startsAt?.toISOString() ?? null,
    endsAt: booking.endsAt?.toISOString() ?? null,
    customer: {
      id: booking.userId ? String(booking.userId) : null,
      name: booking.customer.name,
      email: booking.customer.email,
      phone: booking.customer.phone ?? "",
      accountType: booking.customer.accountType ?? null,
      usn: booking.customer.usn ?? null,
      department: booking.customer.department ?? null,
      institution: booking.customer.institution ?? null,
    },
    price: {
      pricePerHour: booking.price.pricePerHour,
      hours: booking.price.hours,
      subtotal: booking.price.subtotal,
      offerApplied: booking.price.offerApplied ?? false,
      discountPercent: booking.price.discountPercent ?? 0,
      discount: booking.price.discount ?? 0,
      total: booking.price.total,
    },
    status: booking.status ?? "confirmed",
    state,
    paymentStatus: booking.paymentStatus ?? "pending",
    paymentReference: booking.paymentReference ?? "",
    cancellation: booking.cancellation
      ? {
          at: booking.cancellation.at.toISOString(),
          by: booking.cancellation.by as "member" | "admin",
          reason: booking.cancellation.reason ?? "",
        }
      : null,
    purpose: (booking.purpose ?? null) as BookingPurpose | null,
    attendees: booking.attendees ?? null,
    needs: (booking.needs ?? []) as RoomEquipmentType[],
    moves: (booking.moves ?? []).map((m) => ({
      at: m.at.toISOString(),
      fromName: m.fromName,
      toName: m.toName,
      reason: m.reason ?? "",
    })),
    openIssue,
    canCancel:
      viewerIsOwner &&
      state === "upcoming" &&
      !booking.legacy &&
      !!booking.startsAt &&
      canMemberCancel(booking.startsAt, at),
    legacy: booking.legacy ?? false,
    createdAt: booking.createdAt.toISOString(),
  };
}
