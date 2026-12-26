import { z } from "zod";
import { isDateKey } from "./schedule.js";

// Booking settings the admin controls from the admin panel.
export const bookingSettingsSchema = z.object({
  // Discount on the price for CMRIT students and faculty who apply the offer. Whole percent, 0 turns the offer off.
  cmritDiscountPercent: z
    .number({ error: "Discount must be a whole number from 0 to 100" })
    .int("Discount must be a whole number from 0 to 100")
    .min(0, "Discount must be a whole number from 0 to 100")
    .max(100, "Discount must be a whole number from 0 to 100"),
  // 0 = Sunday ... 6 = Saturday.
  closedWeekdays: z
    .array(z.number().int().min(0).max(6), { error: "Closed weekdays must be a list of days" })
    .max(7)
    .refine((days) => new Set(days).size === days.length, "A weekday is listed twice"),
  // Holidays, YYYY-MM-DD.
  closedDates: z
    .array(z.string().refine(isDateKey, "Closed dates must be YYYY-MM-DD"), { error: "Closed dates must be a list" })
    .max(366)
    .refine((dates) => new Set(dates).size === dates.length, "A date is listed twice"),
});
export type BookingSettings = z.infer<typeof bookingSettingsSchema>;

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  cmritDiscountPercent: 0,
  closedWeekdays: [0],
  closedDates: [],
};

// An upcoming booking on a day the admin has just closed (it is kept until the admin cancels it).
export type BookingOnClosedDay = {
  id: string;
  invoiceNumber: string;
  date: string;
  itemName: string;
  customerName: string;
};
