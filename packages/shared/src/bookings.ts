import { z } from "zod";
import { email, numeric, requiredString, requiredTrimmedString } from "./validation.js";

export const BOOKING_STATUSES = ["confirmed", "cancelled", "completed"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const booleanLike = (message: string) =>
  z
    .union([z.boolean(), z.enum(["true", "false", "1", "0"])], { error: message })
    .transform((value) => value === true || value === "true" || value === "1");

export const createBookingSchema = z.object({
  name: requiredTrimmedString("Name is required"),
  phone: z
    .string({ error: "Phone must be 10 digits" })
    .trim()
    .regex(/^\d{10}$/, "Phone must be 10 digits"),
  email: email("Valid email is required"),
  serviceName: requiredString("Service name is required"),
  fee: numeric("Fee must be a number"),
  date: requiredString("Date is required"),
  isCmritStudent: booleanLike("CMRIT student status is required"),
  usn: z.string().optional(),
  branch: z.string().optional(),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const updateBookingStatusSchema = z.object({
  status: z.enum(BOOKING_STATUSES, { error: "Invalid booking status" }).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES, { error: "Invalid payment status" }).optional(),
});
export type UpdateBookingStatusInput = z.infer<typeof updateBookingStatusSchema>;
