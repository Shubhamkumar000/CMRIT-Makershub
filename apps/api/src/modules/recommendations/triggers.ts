import type { Types } from "mongoose";
import { logger } from "../../lib/logger.js";

// Other modules tell the recommendation engine that something changed. The engine is loaded lazily (no import
// cycle with bookings and tickets, which the engine itself uses), and a failure here never fails the action that
// triggered it: the recommendation is simply refreshed on the next change or when the admin opens it.

type Id = Types.ObjectId | string;

async function safely(what: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    logger.error({ err: error, what }, "Recommendation engine trigger failed");
  }
}

// A ticket was created or its status, kind of fault or severity changed.
export const ticketChanged = (ticketId: Id) =>
  safely("ticketChanged", async () => (await import("./recommendation.service.js")).evaluateTicket(ticketId));

export const ticketDeleted = (ticketId: Id) =>
  safely("ticketDeleted", async () =>
    (await import("./recommendation.service.js")).closeForTicket(ticketId, "The ticket was deleted."),
  );

// A booking was made, cancelled or moved, or an event's room or time changed: rooms became free or busy, and a new
// booking may sit on something that already has a fault.
export const scheduleChanged = (subject?: { kind: "booking" | "event"; id: Id }) =>
  safely("scheduleChanged", async () => (await import("./recommendation.service.js")).onScheduleChanged(subject));
