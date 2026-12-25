import { BOOKING_STATUSES, PAYMENT_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const bookingSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    serviceName: { type: String, required: true },
    fee: { type: Number, required: true },
    // KNOWN ISSUE (Phase 3.3): free-text date of booking creation, not the date of use.
    date: { type: String, required: true },
    status: { type: String, enum: BOOKING_STATUSES, default: "confirmed" },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "pending" },
    isCmritStudent: { type: Boolean, required: true },
    usn: String,
    branch: String,
  },
  { timestamps: true },
);

bookingSchema.index({ userId: 1 });
bookingSchema.index({ status: 1 });

export type Booking = InferSchemaType<typeof bookingSchema>;
export type BookingDocument = HydratedDocument<Booking>;
export const BookingModel = model("Booking", bookingSchema);
