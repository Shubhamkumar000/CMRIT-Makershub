import {
  addDays,
  BOOKING_RULES,
  closedReason,
  makerspaceDateKey,
  makerspaceInstant,
  type ScheduleSettings,
} from "@makershub/shared";

// Repairs happen while the MakerSpace is open (technicians work opening hours: 08:00–16:00 less breaks, closed days
// and holidays excluded). Repair times are therefore measured in working hours, and "how long until the booking"
// is the working time the technicians have, not clock time. A fault reported at 15:30 for a 09:00 booking the next
// day has 30 minutes plus one hour, not 17.5 hours.

const HOUR = 3_600_000;
// Far enough for any booking the engine looks at (72 h ahead) and any repair history worth learning from.
const MAX_DAYS = 400;

function openSegments(dateKey: string, settings: ScheduleSettings): Array<[number, number]> {
  if (closedReason(dateKey, settings)) return [];
  return BOOKING_RULES.openingSegments.map(({ start, end }) => [
    makerspaceInstant(dateKey, start).getTime(),
    makerspaceInstant(dateKey, end).getTime(),
  ]);
}

// Working hours between two instants (0 if `to` is not after `from`).
export function workingHoursBetween(from: Date, to: Date, settings: ScheduleSettings): number {
  const a = from.getTime();
  const b = to.getTime();
  if (b <= a) return 0;
  let total = 0;
  let day = makerspaceDateKey(from);
  const lastDay = makerspaceDateKey(to);
  for (let i = 0; i < MAX_DAYS; i += 1) {
    for (const [start, end] of openSegments(day, settings)) {
      const overlap = Math.min(end, b) - Math.max(start, a);
      if (overlap > 0) total += overlap;
    }
    if (day === lastDay) break;
    day = addDays(day, 1);
  }
  return total / HOUR;
}

// The instant at which `hours` working hours after `from` have passed (for "likely fixed by …").
export function addWorkingHours(from: Date, hours: number, settings: ScheduleSettings): Date {
  let remaining = Math.max(0, hours) * HOUR;
  let day = makerspaceDateKey(from);
  const a = from.getTime();
  for (let i = 0; i < MAX_DAYS; i += 1) {
    for (const [start, end] of openSegments(day, settings)) {
      const begin = Math.max(start, a);
      if (end <= begin) continue;
      const available = end - begin;
      if (remaining <= available) return new Date(begin + remaining);
      remaining -= available;
    }
    day = addDays(day, 1);
  }
  return new Date(a + hours * HOUR);
}
