import type { Types } from "mongoose";
import { withAncestors, withDescendants } from "../inventory/inventory.service.js";
import { TicketModel } from "./ticket.model.js";

// Open faults that touch an item: on the item itself, on the room it sits in, or (for a room) on something inside
// it. Used for the heads-up members see on a booking, e.g. "this room has an open issue (projector)".
export async function openIssuesFor(itemIds: readonly Types.ObjectId[]) {
  const result = new Map<string, { reference: string; title: string }>();
  const unique = [...new Map(itemIds.map((id) => [String(id), id])).values()];
  if (unique.length === 0) return result;
  const related = await Promise.all(
    unique.map(async (id) => [...(await withAncestors(id)), ...(await withDescendants(id))].map((i) => i._id)),
  );
  const all = related.flat();
  const tickets = await TicketModel.find({ "item.id": { $in: all }, status: { $in: ["open", "in-progress"] } })
    .select("reference title item.id")
    .sort({ createdAt: -1 })
    .lean();
  unique.forEach((id, i) => {
    const near = new Set(related[i]!.map(String));
    const ticket = tickets.find((t) => t.item?.id && near.has(String(t.item.id)));
    if (ticket) result.set(String(id), { reference: ticket.reference, title: ticket.title });
  });
  return result;
}
