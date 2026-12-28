import { model, Schema, type InferSchemaType } from "mongoose";

// The double-booking guard. A confirmed booking holds one claim per slot it covers; a cancelled one holds none.
//
// Two unique indexes make overbooking impossible at the database level, whatever the timing of requests:
//  - (itemId, slotStart, unit): an item with capacity N hands out units 0..N-1, so a slot can never hold more
//    than N claims;
//  - (userId, slotStart): one person can hold only one booking in any slot, across all items.
// Bookings are written in a transaction together with their claims, so a booking and its claims always agree.
const slotClaimSchema = new Schema(
  {
    itemId: { type: Schema.Types.ObjectId, ref: "Inventory", required: true },
    slotStart: { type: Date, required: true },
    unit: { type: Number, required: true, min: 0 },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { versionKey: false },
);

slotClaimSchema.index({ itemId: 1, slotStart: 1, unit: 1 }, { unique: true });
slotClaimSchema.index({ userId: 1, slotStart: 1 }, { unique: true });
slotClaimSchema.index({ bookingId: 1 });
slotClaimSchema.index({ slotStart: 1 });

export type SlotClaim = InferSchemaType<typeof slotClaimSchema>;
export const SlotClaimModel = model("SlotClaim", slotClaimSchema);
