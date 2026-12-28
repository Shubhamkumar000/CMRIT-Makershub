import { BOOKING_STATUSES, PAYMENT_STATUSES, BOOKING_PURPOSES, ROOM_EQUIPMENT_TYPES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// A booking keeps a snapshot of the item, the member and the price at the time of booking, so the invoice never
// changes when the item, the profile or the discount changes later.
const bookingSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    item: {
      type: new Schema(
        {
          id: { type: Schema.Types.ObjectId, ref: "Inventory", default: null },
          name: { type: String, required: true },
          category: { type: String, default: "" },
          location: { type: String, default: "" },
        },
        { _id: false },
      ),
      required: true,
    },
    // MakerSpace-local date (YYYY-MM-DD) and slots. Null/empty only for bookings made before Phase 3.
    date: { type: String, default: null },
    slots: { type: [{ _id: false, start: String, end: String }], default: [] },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    customer: {
      type: new Schema(
        {
          name: { type: String, required: true },
          email: { type: String, required: true },
          phone: { type: String, default: "" },
          accountType: { type: String, default: null },
          usn: { type: String, default: null },
          department: { type: String, default: null },
          institution: { type: String, default: null },
        },
        { _id: false },
      ),
      required: true,
    },
    price: {
      type: new Schema(
        {
          pricePerHour: { type: Number, required: true },
          hours: { type: Number, required: true },
          subtotal: { type: Number, required: true },
          offerApplied: { type: Boolean, default: false },
          discountPercent: { type: Number, default: 0 },
          discount: { type: Number, default: 0 },
          total: { type: Number, required: true },
        },
        { _id: false },
      ),
      required: true,
    },
    status: { type: String, enum: BOOKING_STATUSES, default: "confirmed" },
    // Rooms only: what it's for, how many people, what they need (used by the recommendation engine).
    purpose: { type: String, enum: [...BOOKING_PURPOSES, null], default: null },
    attendees: { type: Number, default: null, min: 1 },
    needs: { type: [{ type: String, enum: ROOM_EQUIPMENT_TYPES }], default: [] },
    // Moves made by the MakerSpace team (e.g. away from a faulty room).
    moves: {
      type: [
        new Schema(
          {
            at: { type: Date, required: true },
            fromItemId: { type: Schema.Types.ObjectId, ref: "Inventory", default: null },
            fromName: { type: String, required: true },
            toItemId: { type: Schema.Types.ObjectId, ref: "Inventory", required: true },
            toName: { type: String, required: true },
            reason: { type: String, default: "" },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "pending" },
    paymentReference: { type: String, default: "" },
    cancellation: {
      type: new Schema(
        {
          at: { type: Date, required: true },
          by: { type: String, enum: ["member", "admin"], required: true },
          byUserId: { type: Schema.Types.ObjectId, ref: "User" },
          reason: { type: String, default: "" },
        },
        { _id: false },
      ),
      default: null,
    },
    legacy: { type: Boolean, default: false },
  },
  { timestamps: true },
);

bookingSchema.index({ userId: 1, startsAt: -1 });
bookingSchema.index({ startsAt: 1 });
bookingSchema.index({ "item.id": 1, startsAt: 1 });

export type Booking = InferSchemaType<typeof bookingSchema>;
export type BookingDocument = HydratedDocument<Booking>;
export const BookingModel = model("Booking", bookingSchema);

// The booked slots as plain values.
export const slotsOf = (booking: Pick<Booking, "slots">) =>
  booking.slots.map((slot) => ({ start: slot.start ?? "", end: slot.end ?? "" }));
