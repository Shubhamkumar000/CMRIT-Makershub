import { DEFAULT_BOOKING_SETTINGS, type BookingSettings } from "@makershub/shared";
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
  await SettingsModel.updateOne(
    { _id: BOOKING },
    { $set: { ...input, closedDates: [...input.closedDates].sort(), updatedBy: adminId } },
    { upsert: true },
  );
  return getBookingSettings();
}
