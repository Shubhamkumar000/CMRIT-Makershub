# 0008: Shaping tickets, bookings and inventory for the recommendation engine

**Status:** accepted (Phase 3, December 2026); the engine itself comes in a later phase

## Context

A recommendation engine is planned to advise the admin when several things break at once. The product owner's example: two booked rooms, one with a dead projector and one with no lights, an event at 4 PM and 1.5 hours left. Should the admin fix one of them (which?), or move the event to a third room?

Its suggestions will drive ticket priority, so Phase 3 does not build ticket priority by hand. The data has to let the engine answer three questions:

- what is broken;
- what that affects, and when;
- what alternatives are free.

## Decision

**One catalogue for everything.** Bookable things (machines, rooms, computers) and things that can only be reported (chairs, Wi-Fi, air conditioning) are all inventory items with a free-text category and a location.

**Containment.** An item can sit inside another (`parentId`): a projector inside Seminar Room A. A fault in the projector therefore affects bookings of the room.

**Tickets point at items.** A ticket links to the catalogue item (a snapshot plus its id), or to a described location when the thing isn't in the catalogue. Priority is stored but left empty (`null`) for the engine to set.

**Units out of service.** An item records how many of its units are unusable. Capacity, and so the booking calendar, follows from that.

**Impact is already computed.** `GET /api/tickets/:id/impact` returns confirmed bookings in the next 48 hours that use the item or anything it sits inside. The admin ticket page shows it ("1 booking in the next 48 hours depends on this"). This is the first input the engine needs.

## How the engine plugs in later

1. **Inputs.** Assemble them from existing data:
   - open tickets with their items and ancestors;
   - the affected bookings (as in `getTicketImpact`);
   - for each affected booking, free alternatives: the same category, free in the same slots (`getDayAvailability`);
   - how long a fix usually takes, learnt from ticket history (`history` records every status change with time and actor).
2. **Outputs.** Store suggestions in their own collection, e.g. `recommendations: { ticketIds, action: "fix-first" | "move-booking" | ..., rationale, suggestedPriority, status: open | accepted | dismissed }`. When the admin accepts one, set the ticket's `priority` and record who decided. Nothing is applied without the admin.
3. **Trigger.** Run on demand from the admin ticket page, and when a ticket is raised against an item with bookings in the next few hours. No scheduler is needed on the free hosting plan.

## Consequences

- No new data has to be collected before the engine can be built; it reads what Phase 3 already stores.
- Member-facing ticket screens stay simple: members never set priority.
