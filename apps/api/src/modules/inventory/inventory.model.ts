import { INVENTORY_CATEGORIES, INVENTORY_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const inventorySchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    fee: { type: Number, required: true },
    cmritFee: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 0 },
    available: { type: Number, required: true, min: 0 },
    image: { type: String, default: "" },
    category: { type: String, enum: INVENTORY_CATEGORIES, default: "general" },
    status: { type: String, enum: INVENTORY_STATUSES, default: "available" },
  },
  { timestamps: true },
);

inventorySchema.index({ category: 1 });
inventorySchema.index({ status: 1 });
inventorySchema.index({ available: 1 });

export type InventoryItem = InferSchemaType<typeof inventorySchema>;
export type InventoryDocument = HydratedDocument<InventoryItem>;
// Collection name stays "inventories" (Mongoose's pluralisation of the original model name).
export const InventoryModel = model("Inventory", inventorySchema);
