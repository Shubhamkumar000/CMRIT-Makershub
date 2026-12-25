import { z } from "zod";
import { nonNegativeInt, numeric, optionalNonEmptyString, requiredString } from "./validation.js";

export const INVENTORY_CATEGORIES = ["3d-printing", "laser-cutting", "cnc", "electronics", "general"] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const INVENTORY_STATUSES = ["available", "maintenance", "unavailable"] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

export const createInventorySchema = z.object({
  name: requiredString("Name is required"),
  description: requiredString("Description is required"),
  fee: numeric("Fee must be a number"),
  cmritFee: numeric("CMRIT fee must be a number"),
  quantity: nonNegativeInt("Quantity must be a non-negative integer"),
  available: nonNegativeInt("Available must be a non-negative integer"),
  image: z.string().optional(),
  category: z.enum(INVENTORY_CATEGORIES, { error: "Invalid category" }).optional(),
  status: z.enum(INVENTORY_STATUSES, { error: "Invalid status" }).optional(),
});
export type CreateInventoryInput = z.infer<typeof createInventorySchema>;

export const updateInventorySchema = z.object({
  name: optionalNonEmptyString("Name cannot be empty"),
  description: optionalNonEmptyString("Description cannot be empty"),
  fee: numeric("Fee must be a number").optional(),
  cmritFee: numeric("CMRIT fee must be a number").optional(),
  quantity: nonNegativeInt("Quantity must be a non-negative integer").optional(),
  available: nonNegativeInt("Available must be a non-negative integer").optional(),
  image: z.string().optional(),
  category: z.enum(INVENTORY_CATEGORIES, { error: "Invalid category" }).optional(),
  status: z.enum(INVENTORY_STATUSES, { error: "Invalid status" }).optional(),
});
export type UpdateInventoryInput = z.infer<typeof updateInventorySchema>;
