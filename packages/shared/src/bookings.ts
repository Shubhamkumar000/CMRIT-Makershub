import { z } from "zod";
import { DAILY_SLOTS, isDateKey, isSlotStart, type PriceBreakdown } from "./schedule.js";
import {
  BOOKING_PURPOSES,
  ROOM_EQUIPMENT_TYPES,
  type BookingPurpose,
  type RoomEquipmentType,
} from "./recommendations.js";
import { booleanLike, objectId, pageNumber } from "./validation.js";

// Stored status. "Upcoming", "in progress" and "completed" are derived from the time (see BookingState).
export const BOOKING_STATUSES = ["confirmed", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_STATES = ["upcoming", "in-progress", "completed", "cancelled"] as const;
export type BookingState = (typeof BOOKING_STATES)[number];

// Payment happens at the college accounts section; the admin records it here.
export const PAYMENT_STATUSES = ["pending", "paid", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ADMIN_BOOKINGS_PAGE_SIZE = 50;

const dateKey = z.string({ error: "Pick a date" }).refine(isDateKey, "Pick a valid date (YYYY-MM-DD)");

const bookingRequestFields = {
  itemId: objectId("Pick something to book"),
  date: dateKey,
  slots: z
    .array(z.string().refine(isSlotStart, "Unknown time slot"), { error: "Pick at least one time slot" })
    .min(1, "Pick at least one time slot")
    .max(DAILY_SLOTS.length),
  // Members ask for the CMRIT offer explicitly; the API checks eligibility and computes the price.
  applyOffer: booleanLike("applyOffer must be true or false").default(false),
  // Rooms only (the API requires them for a room): what it's for, how many people, and what they need. They let
  // the recommendation engine weigh the booking and find a suitable room if this one has a fault.
  purpose: z.enum(BOOKING_PURPOSES, { error: "Say what the room is for" }).nullable().default(null),
  attendees: z
    .number({ error: "Say how many people" })
    .int("Use a whole number of people")
    .min(1, "At least 1 person")
    .max(5000, "That is more people than any room holds")
    .nullable()
    .default(null),
  needs: z
    .array(z.enum(ROOM_EQUIPMENT_TYPES), { error: "Invalid equipment" })
    .max(ROOM_EQUIPMENT_TYPES.length)
    .default([]),
};

export const createBookingSchema = z.object(bookingRequestFields);
export type CreateBookingInput = z.output<typeof createBookingSchema>;

export const quoteBookingSchema = createBookingSchema;
export type QuoteBookingInput = CreateBookingInput;

export const availabilityQuerySchema = z.object({ itemId: objectId("Invalid item"), date: dateKey });

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500, "Reason must be at most 500 characters").optional(),
});
export type CancelBookingInput = z.output<typeof cancelBookingSchema>;

export const updatePaymentSchema = z.object({
  paymentStatus: z.enum(PAYMENT_STATUSES, { error: "Invalid payment status" }),
  // Receipt number from the accounts section, if any.
  paymentReference: z.string().trim().max(100, "Reference must be at most 100 characters").optional(),
});
export type UpdatePaymentInput = z.output<typeof updatePaymentSchema>;

export const adminBookingsQuerySchema = z.object({
  from: dateKey.optional(),
  to: dateKey.optional(),
  state: z.enum(BOOKING_STATES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  itemId: objectId("Invalid item").optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminBookingsQuery = z.output<typeof adminBookingsQuerySchema>;

// --- API responses ---------------------------------------------------------------------------------------------------

export type SlotAvailability = {
  start: string;
  end: string;
  startsAt: string;
  capacity: number;
  booked: number;
  free: number;
  // Not yet started and within the booking window.
  open: boolean;
  // The signed-in member already holds this slot (on any item).
  mine: boolean;
  // When that booking is for a different item: its name (a member can hold one slot at a time).
  mineElsewhere: string | null;
  // The room is held by a MakerSpace event at this time (the event's name).
  reservedFor: string | null;
};

export type DayAvailability = {
  itemId: string;
  date: string;
  closedReason: string | null;
  slots: SlotAvailability[];
};

export type BookingQuote = {
  item: { id: string; name: string };
  date: string;
  slots: Array<{ start: string; end: string }>;
  startsAt: string;
  endsAt: string;
  offerEligible: boolean;
  price: PriceBreakdown;
};

export type BookingView = {
  id: string;
  invoiceNumber: string;
  item: { id: string | null; name: string; category: string; location: string };
  // Null only for bookings made before Phase 3, which had no time.
  date: string | null;
  slots: Array<{ start: string; end: string }>;
  startsAt: string | null;
  endsAt: string | null;
  customer: {
    id: string | null;
    name: string;
    email: string;
    phone: string;
    accountType: string | null;
    usn: string | null;
    department: string | null;
    institution: string | null;
  };
  price: PriceBreakdown;
  status: BookingStatus;
  state: BookingState;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  cancellation: { at: string; by: "member" | "admin"; reason: string } | null;
  // Rooms only.
  purpose: BookingPurpose | null;
  attendees: number | null;
  needs: RoomEquipmentType[];
  // Moves the MakerSpace team made (e.g. away from a faulty room), oldest first.
  moves: Array<{ at: string; fromName: string; toName: string; reason: string }>;
  // An open fault on what was booked (or the room it is in), shown to the member as a heads-up.
  openIssue: { reference: string; title: string } | null;
  // Members only: whether they can still cancel it themselves.
  canCancel: boolean;
  legacy: boolean;
  createdAt: string;
};
