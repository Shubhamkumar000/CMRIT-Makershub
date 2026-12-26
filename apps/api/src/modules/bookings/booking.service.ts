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
} from "@makershub/shared";
import { Types, type ClientSession, type QueryFilter } from "mongoose";
import { isDuplicateKeyError, runInTransaction } from "../../db/transaction.js";
import { now } from "../../lib/clock.js";
import { conflict, forbidden, notFound, validationFailed } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import { nextSequence, padNumber } from "../../lib/sequence.js";
import { bookableCapacity, InventoryModel, type ItemDocument } from "../inventory/inventory.model.js";
import * as notifications from "../notifications/notification.service.js";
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

type BookingPlan = {
  item: ItemDocument;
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
  return { item, date: input.date, selection, price, offerEligible };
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
      return toBookingView(booking, { viewerIsOwner: true });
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
  return bookings.map((booking) => toBookingView(booking, { viewerIsOwner: true }));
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
        open: !closed && bookingWindowError(slot.startsAt, at) === null,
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

export function toBookingView(booking: BookingDocument, { viewerIsOwner }: { viewerIsOwner: boolean }): BookingView {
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
