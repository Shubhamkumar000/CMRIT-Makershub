// Phase 4 (recommendation engine) data migration, run by scripts/migrations/005-recommendations.ts:
// - catalogue items that are spaces (by name or category: room, hall, lab, auditorium, ...) become rooms; their seats
//   and floor are left empty for the admin to fill in (a room without seats is never suggested as a place to move to);
// - other items get an equipment type guessed from their name and category (the admin can change it);
// - tickets get a fault type guessed from their item and words, and severity "major".
// Kept here, not in the script, so it can be tested. Safe to run more than once.
import { guessFaultType } from "@makershub/shared";
import type { Db } from "mongodb";

type Log = (...args: unknown[]) => void;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const SPACE =
  /\b(room|hall|lab|laboratory|auditorium|studio|classroom|cabin|space|makerspace|workshop area|seminar)\b/i;

export async function migratePhase4(db: Db, { apply, log }: { apply: boolean; log: Log }) {
  const counts = { rooms: 0, roomsNeedingSeats: [] as string[], equipmentTyped: 0, tickets: 0 };

  for await (const item of db.collection("inventories").find({ kind: { $exists: false } })) {
    const name = str(item.name);
    const isRoom = SPACE.test(`${name} ${str(item.category)}`);
    if (isRoom) {
      counts.rooms += 1;
      counts.roomsNeedingSeats.push(name);
      log(`Room: "${name}" (add its seats and floor in Admin → Inventory)`);
    } else {
      counts.equipmentTyped += 1;
    }
    if (!apply) continue;
    await db.collection("inventories").updateOne(
      { _id: item._id },
      {
        $set: isRoom
          ? { kind: "room", seats: null, floor: null, equipmentType: "OTHER" }
          : { kind: "equipment", seats: null, floor: null, equipmentType: guessFaultType(name, str(item.category)) },
      },
    );
  }

  for await (const ticket of db.collection("tickets").find({ faultType: { $exists: false } })) {
    counts.tickets += 1;
    if (!apply) continue;
    const item = (ticket.item ?? {}) as { name?: string; category?: string };
    await db.collection("tickets").updateOne(
      { _id: ticket._id },
      {
        $set: {
          faultType: guessFaultType(str(item.name), str(item.category), str(ticket.title), str(ticket.description)),
          severity: "major",
        },
      },
    );
  }
  return counts;
}
