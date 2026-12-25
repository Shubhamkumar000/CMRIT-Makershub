import type { CreateBookingInput, UpdateBookingStatusInput } from "@makershub/shared";
import type { Types } from "mongoose";
import { notFound } from "../../lib/errors.js";
import { BookingModel } from "./booking.model.js";

const MY_BOOKING_FIELDS = "invoiceNumber serviceName fee date status paymentStatus createdAt";
const USER_SUMMARY_FIELDS = "name email phone";

const generateInvoiceNumber = () => `INV-${Date.now().toString(36).toUpperCase()}`;

// KNOWN ISSUE (Phase 3.3): the fee and the CMRIT discount are taken from the client as submitted.
export async function createBooking(userId: Types.ObjectId, input: CreateBookingInput) {
  return BookingModel.create({
    invoiceNumber: generateInvoiceNumber(),
    name: input.name,
    phone: input.phone,
    email: input.email,
    userId,
    serviceName: input.serviceName,
    fee: input.fee,
    date: input.date,
    isCmritStudent: input.isCmritStudent,
    usn: input.isCmritStudent ? input.usn : undefined,
    branch: input.isCmritStudent ? input.branch : undefined,
  });
}

export const listBookingsForUser = (userId: Types.ObjectId) =>
  BookingModel.find({ userId }).sort({ createdAt: -1 }).select(MY_BOOKING_FIELDS);

export const listAllBookings = () =>
  BookingModel.find().populate("userId", USER_SUMMARY_FIELDS).sort({ createdAt: -1 });

export async function updateBookingStatus(id: string, input: UpdateBookingStatusInput) {
  // Only the fields that were sent are changed.
  const changes = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
  const booking = await BookingModel.findByIdAndUpdate(id, changes, {
    returnDocument: "after",
    runValidators: true,
  }).populate("userId", "name email");
  if (!booking) throw notFound("Booking not found");
  return booking;
}
