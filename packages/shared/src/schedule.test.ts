import { describe, expect, it } from "vitest";
import {
  bookableDateKeys,
  bookingWindowError,
  canMemberCancel,
  closedReason,
  describeBookingTime,
  DAILY_SLOTS,
  formatTime12h,
  isDateKey,
  isOfferEligible,
  makerspaceDateKey,
  makerspaceInstant,
  makerspaceTime,
  priceBooking,
  resolveSlotSelection,
} from "./schedule.js";

// Instants written in IST for readability.
const ist = (local: string) => new Date(`${local}+05:30`);

describe("daily slots", () => {
  it("are the one-hour slots between 8 AM and 4 PM that avoid both breaks", () => {
    expect(DAILY_SLOTS.map((slot) => `${slot.start}-${slot.end}`)).toEqual([
      "08:00-09:00",
      "09:00-10:00",
      "10:20-11:20",
      "11:20-12:20",
      "13:00-14:00",
      "14:00-15:00",
      "15:00-16:00",
    ]);
  });
});

describe("dates and times", () => {
  it("validates real calendar dates", () => {
    expect(isDateKey("2026-12-31")).toBe(true);
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2026-1-01")).toBe(false);
    expect(isDateKey(20261231)).toBe(false);
  });

  it("converts MakerSpace local time to instants and back, across the UTC date line", () => {
    expect(makerspaceInstant("2026-12-28", "08:00").toISOString()).toBe("2026-12-28T02:30:00.000Z");
    // 02:00 IST on the 28th is still the 27th in UTC.
    expect(makerspaceDateKey(new Date("2026-12-27T20:30:00Z"))).toBe("2026-12-28");
    expect(makerspaceTime(new Date("2026-12-27T20:30:00Z"))).toBe("02:00");
  });

  it("formats times for people", () => {
    expect(formatTime12h("08:00")).toBe("8:00 AM");
    expect(formatTime12h("12:20")).toBe("12:20 PM");
    expect(formatTime12h("00:05")).toBe("12:05 AM");
  });
});

describe("closed days", () => {
  const settings = { closedWeekdays: [0], closedDates: ["2026-12-31"] };
  it("closes listed weekdays and holidays", () => {
    expect(closedReason("2026-12-27", settings)).toBe("The MakerSpace is closed on Sundays.");
    expect(closedReason("2026-12-31", settings)).toMatch(/holiday/);
    expect(closedReason("2026-12-28", settings)).toBeNull();
  });
});

describe("booking window", () => {
  const now = ist("2026-12-25T15:30:00");

  it("offers today and the next seven dates", () => {
    expect(bookableDateKeys(now)).toEqual([
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
  });

  it("refuses slots that have started", () => {
    expect(bookingWindowError(ist("2026-12-25T15:00:00"), now)).toMatch(/already started/);
    expect(bookingWindowError(ist("2026-12-25T15:30:00"), now)).toMatch(/already started/);
  });

  it("allows up to exactly seven days from now and no further", () => {
    expect(bookingWindowError(ist("2027-01-01T15:00:00"), now)).toBeNull();
    expect(bookingWindowError(ist("2027-01-01T15:30:00"), now)).toBeNull();
    expect(bookingWindowError(ist("2027-01-01T15:31:00"), now)).toMatch(/7 days ahead/);
  });
});

describe("slot selection", () => {
  it("accepts one unbroken run, in any order, and counts only slot hours", () => {
    const selection = resolveSlotSelection("2026-12-28", ["14:00", "13:00"]);
    expect(selection.ok && selection.hours).toBe(2);
    expect(selection.ok && selection.startsAt.toISOString()).toBe(ist("2026-12-28T13:00:00").toISOString());
    expect(selection.ok && selection.endsAt.toISOString()).toBe(ist("2026-12-28T15:00:00").toISOString());
  });

  it("lets a run continue across a break without charging the break", () => {
    const selection = resolveSlotSelection("2026-12-28", ["09:00", "10:20"]);
    expect(selection.ok && selection.hours).toBe(2);
    expect(selection.ok && selection.endsAt.toISOString()).toBe(ist("2026-12-28T11:20:00").toISOString());
  });

  it("rejects gaps, repeats, unknown slots and bad dates", () => {
    expect(resolveSlotSelection("2026-12-28", ["08:00", "10:20"])).toMatchObject({ ok: false });
    expect(resolveSlotSelection("2026-12-28", ["08:00", "08:00"])).toMatchObject({ ok: false });
    expect(resolveSlotSelection("2026-12-28", ["10:00"])).toMatchObject({ ok: false });
    expect(resolveSlotSelection("2026-12-28", ["16:00"])).toMatchObject({ ok: false });
    expect(resolveSlotSelection("2026-02-30", ["08:00"])).toMatchObject({ ok: false });
    expect(resolveSlotSelection("2026-12-28", [])).toMatchObject({ ok: false });
  });
});

describe("cancellation cut-off", () => {
  const start = ist("2026-12-28T13:00:00");
  it("allows cancelling until one hour before the start", () => {
    expect(canMemberCancel(start, ist("2026-12-28T12:00:00"))).toBe(true);
    expect(canMemberCancel(start, ist("2026-12-28T12:00:01"))).toBe(false);
  });
});

describe("pricing", () => {
  it("charges per hour and applies the offer only when asked and switched on", () => {
    expect(priceBooking({ pricePerHour: 150, hours: 2, discountPercent: 40, applyOffer: false })).toMatchObject({
      subtotal: 300,
      offerApplied: false,
      discount: 0,
      total: 300,
    });
    expect(priceBooking({ pricePerHour: 150, hours: 2, discountPercent: 40, applyOffer: true })).toMatchObject({
      subtotal: 300,
      offerApplied: true,
      discountPercent: 40,
      discount: 120,
      total: 180,
    });
    expect(priceBooking({ pricePerHour: 150, hours: 1, discountPercent: 0, applyOffer: true })).toMatchObject({
      offerApplied: false,
      total: 150,
    });
  });

  it("rounds the discount to whole rupees", () => {
    expect(priceBooking({ pricePerHour: 99, hours: 1, discountPercent: 33, applyOffer: true })).toMatchObject({
      discount: 33,
      total: 66,
    });
  });

  it("gives the offer to CMRIT students and faculty only", () => {
    expect(isOfferEligible({ accountType: "student", email: "a@cmrit.ac.in" })).toBe(true);
    expect(isOfferEligible({ accountType: "faculty", email: "a.b@CMRIT.ac.in" })).toBe(true);
    expect(isOfferEligible({ accountType: "visitor", email: "a@cmrit.ac.in" })).toBe(false);
    expect(isOfferEligible({ accountType: "student", email: "a@gmail.com" })).toBe(false);
    expect(isOfferEligible({ accountType: "admin", email: "a@cmrit.ac.in" })).toBe(false);
  });
});

describe("describeBookingTime", () => {
  it("reads naturally", () => {
    expect(
      describeBookingTime("2026-12-28", [
        { start: "13:00", end: "14:00" },
        { start: "14:00", end: "15:00" },
      ]),
    ).toBe("Mon, 28 Dec 2026, 1:00 PM – 3:00 PM");
  });
});
