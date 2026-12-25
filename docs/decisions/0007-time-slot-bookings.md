# 0007: Time-slot bookings from the inventory, with a database-enforced double-booking guard

**Status:** accepted (Phase 3, December 2026), following the product owner's decisions

## Context

Bookings had no date or time of use: three services were hard-coded in the web app with their prices, the price and the CMRIT discount came from the browser, and anyone could switch on "CMRIT student". Hardware booking took one unit away for good, so stock drained to zero over time.

The product owner decided:

- everything bookable comes from the inventory;
- members book a time slot and run the machine themselves, inside the lab, at a fixed price per hour;
- the MakerSpace is open 8:00–16:00, with breaks 10:00–10:20 and 12:20–13:00;
- slots can be booked up to 7 days ahead and are confirmed straight away if free;
- members can cancel up to 1 hour before;
- one person cannot hold two bookings in the same slot;
- CMRIT students and faculty can apply an offer, a discount percentage set by the admin;
- payment is made at the college accounts section, against a printed invoice.

## Decision

**Calendar.** The rules live in `packages/shared/src/schedule.ts` as pure functions used by both the API (to enforce them) and the web app (to show them):

- one-hour slots that never run into a break: 08:00, 09:00, 10:20, 11:20, 13:00, 14:00, 15:00;
- a booking is one unbroken run of slots on one day, and may continue across a break, which is not charged;
- times are India Standard Time, a fixed UTC+05:30 with no daylight saving;
- closed weekdays (Sunday by default) and holidays are admin settings.

**Price.** The API computes it: `price per hour × hours`, minus `round(subtotal × discount%)` when an eligible member applies the offer. Eligible means a student or faculty account on a `@cmrit.ac.in` address. Amounts are whole rupees. The booking stores a snapshot of the item, the member's details and the price, so the invoice never changes afterwards.

**Capacity per slot, not stock.** An item's capacity is `quantity − units out of service`. Nothing is taken out of stock: a unit is free again when its slot ends, and when a booking is cancelled.

**Double-booking guard.** Each confirmed booking holds one *slot claim* per slot: `(item, slotStart, unit, booking, user)`. Two unique indexes make overbooking impossible however requests interleave:

- `(item, slotStart, unit)`: units are numbered `0 … capacity−1`, so a slot can never hold more than `capacity` claims;
- `(user, slotStart)`: one booking per person per slot, across all items.

A booking and its claims are written in one MongoDB transaction, so they always agree, and a multi-slot booking is all or nothing.

Each request picks the lowest free unit. Two requests that read the same claims therefore pick the same unit, and the index lets exactly one through. The loser retries with fresh data (or finds the slot full); the driver retries write conflicts automatically. The test suite fires 12 simultaneous requests at a 3-unit item: exactly 3 succeed, with units 0, 1 and 2 used once each.

**Capacity changes.** The admin may lower quantity, mark units out of service, archive an item or make it unbookable. Existing bookings are never cancelled automatically. The update response lists upcoming slots holding more bookings than the new capacity, and the admin decides what to do. New bookings are refused in those slots.

## Consequences

- MongoDB must be a replica set for transactions. Atlas always is; tests and the smoke test use a single-member in-memory replica set. A plain local `mongod` must be started with `--replSet` for bookings to work.
- Old bookings, which had no time, are kept as history only (`legacy: true`, migration 002).
- Opening hours and slot length are code constants for now; making them admin settings later is a contained change in `schedule.ts`, plus a settings field.
- Invoice numbers (`MH-<year>-00001`) and ticket numbers (`TKT-00001`) come from a counter collection, updated inside the same transaction, so numbers never repeat or skip.
