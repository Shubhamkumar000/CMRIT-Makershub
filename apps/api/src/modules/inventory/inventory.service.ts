import { INVENTORY_CATEGORIES, isOneOf, type CreateInventoryInput, type UpdateInventoryInput } from "@makershub/shared";
import { badRequest, notFound } from "../../lib/errors.js";
import { InventoryModel } from "./inventory.model.js";

export const listInventory = () => InventoryModel.find().sort({ category: 1, name: 1 });

// An unknown category matches nothing, so it is answered without a query.
export const listInventoryByCategory = async (category: string) =>
  isOneOf(INVENTORY_CATEGORIES, category) ? InventoryModel.find({ category }).sort({ name: 1 }) : [];

export const addInventoryItem = (input: CreateInventoryInput) =>
  InventoryModel.create({
    name: input.name,
    description: input.description,
    fee: input.fee,
    cmritFee: input.cmritFee,
    quantity: input.quantity,
    available: input.available,
    image: input.image || "",
    category: input.category || "general",
    status: input.status || "available",
  });

export async function updateInventoryItem(id: string, input: UpdateInventoryInput) {
  const item = await InventoryModel.findByIdAndUpdate(id, input, { returnDocument: "after", runValidators: true });
  if (!item) throw notFound("Inventory item not found");
  return item;
}

export async function deleteInventoryItem(id: string) {
  const item = await InventoryModel.findByIdAndDelete(id);
  if (!item) throw notFound("Inventory item not found");
}

// Reserves one unit. A single atomic update, so concurrent bookings can never take the same last unit.
// KNOWN ISSUE (Phase 3.3): units are never returned to stock.
export async function reserveUnit(id: string) {
  const item = await InventoryModel.findOneAndUpdate(
    { _id: id, status: "available", available: { $gt: 0 } },
    { $inc: { available: -1 } },
    { returnDocument: "after" },
  );
  if (item) return item;

  if (!(await InventoryModel.exists({ _id: id }))) throw notFound("Inventory item not found");
  throw badRequest("Equipment is not available for booking");
}
