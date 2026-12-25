import { z } from "zod";
import { booleanLike, nonNegativeInt, objectId } from "./validation.js";

// The MakerSpace catalogue: everything that can be booked (machines, rooms, computers) or reported as broken
// (machines, rooms, furniture, Wi-Fi, ...). Categories are free text the admin chooses, so the catalogue is dynamic.

export const ITEM_STATUSES = ["active", "archived"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const MAX_ITEM_QUANTITY = 10_000;
export const MAX_PRICE_PER_HOUR = 100_000;

const trimmed = (max: number, message: string) => z.string({ error: message }).trim().max(max, message);

// Field rules without defaults, shared by create (which adds defaults) and update (where every field is optional).
const itemFields = {
  name: trimmed(120, "Name must be at most 120 characters").min(1, "Name is required"),
  description: trimmed(2000, "Description must be at most 2000 characters"),
  category: trimmed(60, "Category must be at most 60 characters").min(1, "Category is required"),
  location: trimmed(120, "Location must be at most 120 characters"),
  // The item this one is part of or sits inside, e.g. a projector inside "Seminar Room A".
  parentId: objectId("Invalid parent item").nullable(),
  quantity: nonNegativeInt("Quantity must be a whole number, 0 or more").pipe(
    z.number().max(MAX_ITEM_QUANTITY, `Quantity can be at most ${MAX_ITEM_QUANTITY}`),
  ),
  // Units that exist but cannot be used right now (broken, under repair). Bookings use the rest.
  unitsOutOfService: nonNegativeInt("Units out of service must be a whole number, 0 or more"),
  bookable: booleanLike("Bookable must be true or false"),
  // Whole rupees per hour of use. Required for bookable items; 0 means free.
  pricePerHour: nonNegativeInt("Price per hour must be a whole number of rupees")
    .pipe(z.number().max(MAX_PRICE_PER_HOUR, `Price per hour can be at most ₹${MAX_PRICE_PER_HOUR}`))
    .nullable(),
  // Offered in the "Report an issue" list.
  reportable: booleanLike("Reportable must be true or false"),
  image: z.union([z.literal(""), z.url({ error: "Image must be a URL" }).max(500)]),
};

type ItemShape = {
  quantity: number;
  unitsOutOfService: number;
  bookable: boolean;
  pricePerHour: number | null;
};

// Rules that involve more than one field. Also run by the API on the merged document after a partial update.
export function itemRuleErrors(item: ItemShape): Array<{ path: string; msg: string }> {
  const errors: Array<{ path: string; msg: string }> = [];
  if (item.unitsOutOfService > item.quantity) {
    errors.push({ path: "unitsOutOfService", msg: "Units out of service cannot be more than the quantity" });
  }
  if (item.bookable && item.pricePerHour == null) {
    errors.push({ path: "pricePerHour", msg: "Set a price per hour for a bookable item (0 for free)" });
  }
  return errors;
}

export const createItemSchema = z
  .object({
    ...itemFields,
    description: itemFields.description.default(""),
    location: itemFields.location.default(""),
    parentId: itemFields.parentId.default(null),
    unitsOutOfService: itemFields.unitsOutOfService.default(0),
    bookable: itemFields.bookable.default(false),
    pricePerHour: itemFields.pricePerHour.default(null),
    reportable: itemFields.reportable.default(true),
    image: itemFields.image.default(""),
  })
  .superRefine((value, ctx) => {
    for (const error of itemRuleErrors(value)) ctx.addIssue({ code: "custom", path: [error.path], message: error.msg });
  });
export type CreateItemInput = z.output<typeof createItemSchema>;

// Partial update: only the fields sent change. Cross-field rules are checked by the API on the merged item.
export const updateItemSchema = z
  .object({ ...itemFields, status: z.enum(ITEM_STATUSES, { error: "Invalid status" }) })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");
export type UpdateItemInput = z.output<typeof updateItemSchema>;

export const itemListQuerySchema = z.object({
  bookable: booleanLike("bookable must be true or false").optional(),
  reportable: booleanLike("reportable must be true or false").optional(),
  // Admin only: include archived items.
  includeArchived: booleanLike("includeArchived must be true or false").optional(),
  q: z.string().trim().max(100).optional(),
});
export type ItemListQuery = z.output<typeof itemListQuerySchema>;

// An item as the API returns it.
export type CatalogItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  location: string;
  parentId: string | null;
  parentName: string | null;
  quantity: number;
  unitsOutOfService: number;
  // quantity - unitsOutOfService: how many can be booked in any one slot.
  capacity: number;
  bookable: boolean;
  pricePerHour: number | null;
  reportable: boolean;
  image: string;
  status: ItemStatus;
  // Bookable items only: free units in the slot running now, or null outside opening hours.
  freeNow: number | null;
  createdAt: string;
  updatedAt: string;
};

// Upcoming slots where more units are booked than the item now has (after a quantity cut or units out of service).
export type OverbookedSlot = { startsAt: string; booked: number; capacity: number; bookingIds: string[] };
