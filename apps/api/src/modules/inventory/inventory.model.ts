import { FAULT_TYPES, ITEM_KINDS, ITEM_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// One catalogue entry: something that can be booked, reported as broken, or both. See packages/shared/inventory.ts.
const itemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    category: { type: String, required: true, trim: true },
    location: { type: String, default: "" },
    parentId: { type: Schema.Types.ObjectId, ref: "Inventory", default: null },
    quantity: { type: Number, required: true, min: 0 },
    unitsOutOfService: { type: Number, default: 0, min: 0 },
    bookable: { type: Boolean, default: false },
    pricePerHour: { type: Number, default: null, min: 0 },
    reportable: { type: Boolean, default: true },
    image: { type: String, default: "" },
    status: { type: String, enum: ITEM_STATUSES, default: "active" },
    // Rooms have seats and a floor; equipment has a type (what kind of thing breaks). See shared/inventory.ts.
    kind: { type: String, enum: ITEM_KINDS, default: "equipment" },
    seats: { type: Number, default: null, min: 1 },
    floor: { type: Number, default: null },
    equipmentType: { type: String, enum: FAULT_TYPES, default: "OTHER" },
  },
  { timestamps: true },
);

itemSchema.index({ status: 1, category: 1, name: 1 });
itemSchema.index({ parentId: 1 });
itemSchema.index({ kind: 1, status: 1 });

export type Item = InferSchemaType<typeof itemSchema>;
export type ItemDocument = HydratedDocument<Item>;
// Collection name stays "inventories" (Mongoose's pluralisation of the original model name).
export const InventoryModel = model("Inventory", itemSchema);

// Units that can be booked in any one slot. Zero when the item is archived or not bookable.
export const bookableCapacity = (item: Pick<Item, "status" | "bookable" | "quantity" | "unitsOutOfService">) =>
  item.status === "active" && item.bookable ? Math.max(0, item.quantity - (item.unitsOutOfService ?? 0)) : 0;
