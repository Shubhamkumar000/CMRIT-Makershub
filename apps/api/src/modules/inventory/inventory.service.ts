import {
  DAILY_SLOTS,
  itemRuleErrors,
  makerspaceDateKey,
  makerspaceInstant,
  type CatalogItem,
  type CreateItemInput,
  type ItemListQuery,
  type OverbookedSlot,
  type UpdateItemInput,
  guessFaultType,
  ROOM_EQUIPMENT_TYPES,
  type FaultType,
  type ItemKind,
  type RoomEquipmentType,
} from "@makershub/shared";
import { Types, type QueryFilter } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, notFound, validationFailed } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import { BookingModel } from "../bookings/booking.model.js";
import { SlotClaimModel } from "../bookings/slot-claim.model.js";
import { TicketModel } from "../tickets/ticket.model.js";
import { bookableCapacity, InventoryModel, type Item, type ItemDocument } from "./inventory.model.js";

const MAX_NESTING = 5;

// The slot running at `at`, as an instant, or null outside opening hours.
function currentSlotStart(at: Date): Date | null {
  const dateKey = makerspaceDateKey(at);
  for (const slot of DAILY_SLOTS) {
    const start = makerspaceInstant(dateKey, slot.start);
    const end = makerspaceInstant(dateKey, slot.end);
    if (start <= at && at < end) return start;
  }
  return null;
}

async function claimsInSlot(itemIds: Types.ObjectId[], slotStart: Date) {
  const rows = await SlotClaimModel.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { itemId: { $in: itemIds }, slotStart } },
    { $group: { _id: "$itemId", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

// API shape for a list of items, with parent names and (for bookable items) the free units right now.
async function toCatalogItems(items: ItemDocument[]): Promise<CatalogItem[]> {
  const parentIds = [
    ...new Set(
      items
        .map((item) => item.parentId)
        .filter(Boolean)
        .map(String),
    ),
  ];
  const parents = parentIds.length
    ? await InventoryModel.find({ _id: { $in: parentIds } })
        .select("name")
        .lean()
    : [];
  const parentNames = new Map(parents.map((parent) => [String(parent._id), parent.name]));

  // Rooms list the kinds of equipment placed inside them (what a booking of the room can ask for).
  const roomIds = items.filter((item) => item.kind === "room").map((item) => item._id);
  const equipmentInside = roomIds.length
    ? await InventoryModel.find({ parentId: { $in: roomIds }, status: "active", kind: { $ne: "room" } })
        .select("parentId equipmentType")
        .lean()
    : [];
  const roomEquipment = new Map<string, Set<RoomEquipmentType>>();
  for (const child of equipmentInside) {
    const type = child.equipmentType as RoomEquipmentType;
    if (!(ROOM_EQUIPMENT_TYPES as readonly string[]).includes(type)) continue;
    const key = String(child.parentId);
    roomEquipment.set(key, (roomEquipment.get(key) ?? new Set()).add(type));
  }

  const slotStart = currentSlotStart(now());
  const bookableIds = items.filter((item) => bookableCapacity(item) > 0).map((item) => item._id);
  const busy = slotStart && bookableIds.length ? await claimsInSlot(bookableIds, slotStart) : new Map<string, number>();

  return items.map((item) => {
    const capacity = Math.max(0, item.quantity - (item.unitsOutOfService ?? 0));
    const bookableNow = bookableCapacity(item);
    return {
      id: String(item._id),
      name: item.name,
      description: item.description ?? "",
      category: item.category,
      location: item.location ?? "",
      parentId: item.parentId ? String(item.parentId) : null,
      parentName: item.parentId ? (parentNames.get(String(item.parentId)) ?? null) : null,
      quantity: item.quantity,
      unitsOutOfService: item.unitsOutOfService ?? 0,
      capacity,
      bookable: item.bookable ?? false,
      pricePerHour: item.pricePerHour ?? null,
      reportable: item.reportable ?? true,
      image: item.image ?? "",
      kind: (item.kind ?? "equipment") as ItemKind,
      seats: item.seats ?? null,
      floor: item.floor ?? null,
      equipmentType: (item.equipmentType ?? "OTHER") as FaultType,
      roomEquipment: ROOM_EQUIPMENT_TYPES.filter((t) => roomEquipment.get(String(item._id))?.has(t)),
      status: item.status ?? "active",
      freeNow: item.bookable && slotStart ? Math.max(0, bookableNow - (busy.get(String(item._id)) ?? 0)) : null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  });
}

export const toCatalogItem = async (item: ItemDocument) => (await toCatalogItems([item]))[0]!;

export async function listItems(query: ItemListQuery, { admin }: { admin: boolean }) {
  const filter: QueryFilter<Item> = {};
  if (!(admin && query.includeArchived)) filter.status = "active";
  if (query.bookable !== undefined) filter.bookable = query.bookable;
  if (query.reportable !== undefined) filter.reportable = query.reportable;
  if (query.kind === "room") filter.kind = "room";
  else if (query.kind === "equipment") filter.kind = { $ne: "room" };
  if (query.q) {
    const pattern = containsInsensitive(query.q);
    filter.$or = [{ name: pattern }, { category: pattern }, { location: pattern }];
  }
  const items = await InventoryModel.find(filter).sort({ category: 1, name: 1 });
  return toCatalogItems(items);
}

export async function listCategories() {
  const categories: string[] = await InventoryModel.distinct("category", { status: "active" });
  return categories.sort((a, b) => a.localeCompare(b));
}

// Archived items are visible to the admin only.
export async function getItem(id: string, { admin }: { admin: boolean }) {
  const item = Types.ObjectId.isValid(id) ? await InventoryModel.findById(id) : null;
  if (!item || (!admin && item.status !== "active")) throw notFound("Item not found");
  return item;
}

// The item and the items it sits inside, nearest first (projector → Seminar Room A → Block B).
export async function withAncestors(itemId: Types.ObjectId): Promise<Array<{ _id: Types.ObjectId; name: string }>> {
  const chain: Array<{ _id: Types.ObjectId; name: string }> = [];
  let currentId: Types.ObjectId | null = itemId;
  while (currentId && chain.length <= MAX_NESTING) {
    const current: { _id: Types.ObjectId; name: string; parentId?: Types.ObjectId | null } | null =
      await InventoryModel.findById(currentId).select("name parentId").lean();
    if (!current || chain.some((entry) => entry._id.equals(current._id))) break;
    chain.push({ _id: current._id, name: current.name });
    currentId = current.parentId ?? null;
  }
  return chain;
}

// Everything inside the item, at any depth (Electronics Lab → soldering station, oscilloscope …).
export async function withDescendants(itemId: Types.ObjectId): Promise<Array<{ _id: Types.ObjectId; name: string }>> {
  const found: Array<{ _id: Types.ObjectId; name: string }> = [];
  let level = [itemId];
  for (let depth = 0; depth < MAX_NESTING && level.length > 0; depth++) {
    const children: Array<{ _id: Types.ObjectId; name: string }> = await InventoryModel.find({
      parentId: { $in: level },
    })
      .select("name")
      .lean();
    const fresh = children.filter((child) => !child._id.equals(itemId) && !found.some((f) => f._id.equals(child._id)));
    found.push(...fresh.map((child) => ({ _id: child._id, name: child.name })));
    level = fresh.map((child) => child._id);
  }
  return found;
}

async function assertValidParent(itemId: Types.ObjectId | null, parentId: string | null) {
  if (!parentId) return;
  const parent = await InventoryModel.findById(parentId).select("_id status");
  if (!parent) throw validationFailed([{ path: "parentId", msg: "The parent item does not exist" }]);
  const chain = await withAncestors(parent._id);
  if (itemId && chain.some((entry) => entry._id.equals(itemId))) {
    throw validationFailed([{ path: "parentId", msg: "An item cannot sit inside itself" }]);
  }
  if (chain.length >= MAX_NESTING) {
    throw validationFailed([{ path: "parentId", msg: `Items can be nested at most ${MAX_NESTING} levels deep` }]);
  }
}

export async function createItem(input: CreateItemInput) {
  await assertValidParent(null, input.parentId);
  // Equipment whose type wasn't chosen gets a guess from its name and category (the admin can change it).
  const equipmentType =
    input.kind === "equipment" && input.equipmentType === "OTHER"
      ? guessFaultType(input.name, input.category)
      : input.equipmentType;
  const item = await InventoryModel.create({
    ...input,
    equipmentType,
    seats: input.kind === "room" ? input.seats : null,
  });
  return toCatalogItem(item);
}

// Upcoming slots of an item that now hold more bookings than it can take.
export async function findOverbookedSlots(item: ItemDocument): Promise<OverbookedSlot[]> {
  const capacity = bookableCapacity(item);
  const rows = await SlotClaimModel.aggregate<{ _id: Date; booked: number; bookingIds: Types.ObjectId[] }>([
    { $match: { itemId: item._id, slotStart: { $gte: now() } } },
    { $group: { _id: "$slotStart", booked: { $sum: 1 }, bookingIds: { $addToSet: "$bookingId" } } },
    { $match: { booked: { $gt: capacity } } },
    { $sort: { _id: 1 } },
  ]);
  return rows.map((row) => ({
    startsAt: row._id.toISOString(),
    booked: row.booked,
    capacity,
    bookingIds: row.bookingIds.map(String),
  }));
}

export async function updateItem(id: string, input: UpdateItemInput) {
  const item = await getItem(id, { admin: true });
  item.set(input);
  if (item.kind !== "room") item.seats = null;
  const errors = itemRuleErrors({
    kind: (item.kind ?? "equipment") as ItemKind,
    seats: item.seats ?? null,
    quantity: item.quantity,
    unitsOutOfService: item.unitsOutOfService ?? 0,
    bookable: item.bookable ?? false,
    pricePerHour: item.pricePerHour ?? null,
  });
  if (errors.length > 0) throw validationFailed(errors);
  if (input.parentId !== undefined) await assertValidParent(item._id, input.parentId);

  await item.save();
  // Existing bookings are never cancelled automatically; the admin sees what no longer fits and decides.
  return { item: await toCatalogItem(item), overbookedSlots: await findOverbookedSlots(item) };
}

// Items with history (bookings or tickets) or with items inside them are archived instead, so history stays intact.
export async function deleteItem(id: string) {
  const item = await getItem(id, { admin: true });
  const [bookings, tickets, children] = await Promise.all([
    BookingModel.exists({ "item.id": item._id }),
    TicketModel.exists({ "item.id": item._id }),
    InventoryModel.exists({ parentId: item._id }),
  ]);
  if (bookings || tickets) {
    throw conflict("This item has bookings or tickets. Archive it instead, so their history is kept.");
  }
  if (children) throw conflict("Other items sit inside this one. Move or delete them first, or archive it.");
  await item.deleteOne();
}
