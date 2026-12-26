import {
  closedReason,
  DEFAULT_BOOKING_SETTINGS,
  makerspaceDateKey,
  type BookingSettings,
  type BookingOnClosedDay,
} from "@makershub/shared";
import { now } from "../../lib/clock.js";
import { BookingModel } from "../bookings/booking.model.js";
import type { Types } from "mongoose";
import { SettingsModel } from "./settings.model.js";

const BOOKING = "booking";

// The booking settings, with defaults for anything never saved.
export async function getBookingSettings(): Promise<BookingSettings> {
  const doc = await SettingsModel.findById(BOOKING).lean();
  return {
    cmritDiscountPercent: doc?.cmritDiscountPercent ?? DEFAULT_BOOKING_SETTINGS.cmritDiscountPercent,
    closedWeekdays: doc?.closedWeekdays ?? DEFAULT_BOOKING_SETTINGS.closedWeekdays,
    closedDates: doc?.closedDates ?? DEFAULT_BOOKING_SETTINGS.closedDates,
  };
}

export async function updateBookingSettings(input: BookingSettings, adminId: Types.ObjectId) {
  const before = await getBookingSettings();
  await SettingsModel.updateOne(
    { _id: BOOKING },
    { $set: { ...input, closedDates: [...input.closedDates].sort(), updatedBy: adminId } },
    { upsert: true },
  );
  const settings = await getBookingSettings();
  return { settings, affectedBookings: await bookingsOnNewlyClosedDays(before, settings) };
}

// Upcoming bookings on days that this change closed. They are kept: the admin decides whether to cancel them.
async function bookingsOnNewlyClosedDays(
  before: BookingSettings,
  after: BookingSettings,
): Promise<BookingOnClosedDay[]> {
  const today = makerspaceDateKey(now());
  const upcoming = await BookingModel.find({ status: "confirmed", date: { $gte: today } })
    .select("invoiceNumber date item.name customer.name")
    .sort({ date: 1 })
    .lean();
  return upcoming
    .filter((b) => b.date && closedReason(b.date, after) !== null && closedReason(b.date, before) === null)
    .map((b) => ({
      id: String(b._id),
      invoiceNumber: b.invoiceNumber,
      date: b.date!,
      itemName: b.item.name,
      customerName: b.customer.name,
    }));
}
