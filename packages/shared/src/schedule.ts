// The MakerSpace booking calendar: opening hours, slots, the booking window and pricing.
// Pure functions shared by the API (which enforces them) and the web app (which shows them), so both always agree.
//
// Times are MakerSpace local time, India Standard Time (UTC+05:30). India has no daylight saving time, so a fixed
// offset is exact. A "date key" is a calendar date in that zone, written YYYY-MM-DD; a slot start is "HH:MM".

import { isCmritEmail } from "./accounts.js";

export const MAKERSPACE_UTC_OFFSET_MINUTES = 330;
export const MAKERSPACE_TIME_ZONE = "Asia/Kolkata";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const BOOKING_RULES = {
  slotMinutes: 60,
  // Open 08:00–16:00 with breaks 10:00–10:20 and 12:20–13:00. Slots never run into a break.
  openingSegments: [
    { start: "08:00", end: "10:00" },
    { start: "10:20", end: "12:20" },
    { start: "13:00", end: "16:00" },
  ],
  breaks: [
    { start: "10:00", end: "10:20" },
    { start: "12:20", end: "13:00" },
  ],
  // A slot can be booked once it is no further away than this.
  advanceDays: 7,
  // Members can cancel up to this long before their booking starts.
  cancellationCutoffMinutes: 60,
} as const;

export type DailySlot = { index: number; start: string; end: string };

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

const toHhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// Every bookable slot of an open day, in order: 08:00, 09:00, 10:20, 11:20, 13:00, 14:00, 15:00.
export const DAILY_SLOTS: readonly DailySlot[] = BOOKING_RULES.openingSegments
  .flatMap(({ start, end }) => {
    const slots: Array<{ start: string; end: string }> = [];
    for (let at = toMinutes(start); at + BOOKING_RULES.slotMinutes <= toMinutes(end); at += BOOKING_RULES.slotMinutes) {
      slots.push({ start: toHhmm(at), end: toHhmm(at + BOOKING_RULES.slotMinutes) });
    }
    return slots;
  })
  .map((slot, index) => ({ index, ...slot }));

const SLOT_BY_START = new Map(DAILY_SLOTS.map((slot) => [slot.start, slot]));

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// True for a real calendar date written YYYY-MM-DD (rejects 2026-02-30).
export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m! - 1 && date.getUTCDate() === d;
}

export const isSlotStart = (value: unknown): value is string => typeof value === "string" && SLOT_BY_START.has(value);

// The instant a MakerSpace-local date and time happen.
export function makerspaceInstant(dateKey: string, hhmm: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!, hh, mm) - MAKERSPACE_UTC_OFFSET_MINUTES * MINUTE);
}

// The MakerSpace-local calendar date of an instant.
export const makerspaceDateKey = (instant: Date): string =>
  new Date(instant.getTime() + MAKERSPACE_UTC_OFFSET_MINUTES * MINUTE).toISOString().slice(0, 10);

// The MakerSpace-local time of day of an instant, as HH:MM.
export const makerspaceTime = (instant: Date): string =>
  new Date(instant.getTime() + MAKERSPACE_UTC_OFFSET_MINUTES * MINUTE).toISOString().slice(11, 16);

export const weekdayOf = (dateKey: string): number => new Date(`${dateKey}T00:00:00Z`).getUTCDay();

export const addDays = (dateKey: string, days: number): string =>
  new Date(new Date(`${dateKey}T00:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);

export type ScheduleSettings = { closedWeekdays: readonly number[]; closedDates: readonly string[] };

// Why the MakerSpace is closed on a date, or null when it is open.
export function closedReason(dateKey: string, settings: ScheduleSettings): string | null {
  if (settings.closedDates.includes(dateKey)) return "The MakerSpace is closed on this date (holiday).";
  const weekday = weekdayOf(dateKey);
  if (settings.closedWeekdays.includes(weekday)) return `The MakerSpace is closed on ${WEEKDAY_NAMES[weekday]}s.`;
  return null;
}

// The latest instant a booking may start: exactly advanceDays from now.
export const latestBookableStart = (now: Date): Date => new Date(now.getTime() + BOOKING_RULES.advanceDays * DAY);

// The dates a member can pick: today up to the date advanceDays from now (8 calendar dates).
export function bookableDateKeys(now: Date): string[] {
  const first = makerspaceDateKey(now);
  const last = makerspaceDateKey(latestBookableStart(now));
  const keys: string[] = [];
  for (let key = first; key <= last; key = addDays(key, 1)) keys.push(key);
  return keys;
}

// Why a slot starting at `start` cannot be booked at `now` (in the past or too far ahead), or null.
export function bookingWindowError(start: Date, now: Date): string | null {
  if (start.getTime() <= now.getTime()) return "This slot has already started. Pick a later slot.";
  if (start.getTime() > latestBookableStart(now).getTime()) {
    return `Slots can be booked up to ${BOOKING_RULES.advanceDays} days ahead.`;
  }
  return null;
}

export type ResolvedSlot = DailySlot & { startsAt: Date; endsAt: Date };
export type SlotSelection =
  { ok: true; slots: ResolvedSlot[]; startsAt: Date; endsAt: Date; hours: number } | { ok: false; error: string };

// Checks the slots picked for one booking on one date: known slot starts, no repeats, one unbroken run
// (consecutive slots; a run may continue across a break, which is never charged).
export function resolveSlotSelection(dateKey: string, slotStarts: readonly string[]): SlotSelection {
  if (!isDateKey(dateKey)) return { ok: false, error: "Pick a valid date" };
  if (slotStarts.length === 0) return { ok: false, error: "Pick at least one time slot" };
  if (new Set(slotStarts).size !== slotStarts.length) return { ok: false, error: "A time slot was picked twice" };

  const slots: DailySlot[] = [];
  for (const start of slotStarts) {
    const slot = SLOT_BY_START.get(start);
    if (!slot) return { ok: false, error: `${start} is not a bookable time slot` };
    slots.push(slot);
  }
  slots.sort((a, b) => a.index - b.index);
  for (let i = 1; i < slots.length; i += 1) {
    if (slots[i]!.index !== slots[i - 1]!.index + 1) {
      return { ok: false, error: "Pick consecutive time slots (book separate times as separate bookings)" };
    }
  }

  const resolved = slots.map((slot) => ({
    ...slot,
    startsAt: makerspaceInstant(dateKey, slot.start),
    endsAt: makerspaceInstant(dateKey, slot.end),
  }));
  return {
    ok: true,
    slots: resolved,
    startsAt: resolved[0]!.startsAt,
    endsAt: resolved[resolved.length - 1]!.endsAt,
    hours: (resolved.length * BOOKING_RULES.slotMinutes) / 60,
  };
}

// Whether a member may still cancel a booking starting at `start`.
export const canMemberCancel = (start: Date, now: Date): boolean =>
  start.getTime() - now.getTime() >= BOOKING_RULES.cancellationCutoffMinutes * MINUTE;

// --- Pricing -------------------------------------------------------------------------------------------------------

// CMRIT students and faculty, on their cmrit.ac.in address, can apply the CMRIT offer.
export const isOfferEligible = (user: { accountType?: string | null; email?: string | null }): boolean =>
  (user.accountType === "student" || user.accountType === "faculty") && isCmritEmail(user.email ?? "");

export type PriceBreakdown = {
  pricePerHour: number;
  hours: number;
  subtotal: number;
  offerApplied: boolean;
  discountPercent: number;
  discount: number;
  total: number;
};

// Whole rupees throughout: prices are whole rupees and the discount is rounded to the nearest rupee.
export function priceBooking(input: {
  pricePerHour: number;
  hours: number;
  discountPercent: number;
  applyOffer: boolean;
}): PriceBreakdown {
  const subtotal = input.pricePerHour * input.hours;
  const offerApplied = input.applyOffer && input.discountPercent > 0;
  const discountPercent = offerApplied ? input.discountPercent : 0;
  const discount = Math.round((subtotal * discountPercent) / 100);
  return {
    pricePerHour: input.pricePerHour,
    hours: input.hours,
    subtotal,
    offerApplied,
    discountPercent,
    discount,
    total: subtotal - discount,
  };
}

// "08:00" → "8:00 AM"
export function formatTime12h(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h! >= 12 ? "PM" : "AM";
  const hour = h! % 12 === 0 ? 12 : h! % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

// "2026-12-28" → "Mon, 28 Dec 2026"
export function formatDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return `${WEEKDAY_NAMES[weekdayOf(dateKey)]!.slice(0, 3)}, ${d} ${MONTH_NAMES[m! - 1]} ${y}`;
}

// "Mon, 28 Dec 2026, 1:00 PM – 3:00 PM"
export function describeBookingTime(dateKey: string, slots: ReadonlyArray<{ start: string; end: string }>): string {
  if (slots.length === 0) return formatDateKey(dateKey);
  return `${formatDateKey(dateKey)}, ${formatTime12h(slots[0]!.start)} – ${formatTime12h(slots[slots.length - 1]!.end)}`;
}
