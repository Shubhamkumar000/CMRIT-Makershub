import { eventPhaseOf, MAKERSPACE_TIME_ZONE, type EventView } from "@makershub/shared";

const fmt = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: MAKERSPACE_TIME_ZONE, ...options });

// "Sat, 15 Jan · 9:00 am" or a range across days: "15 – 16 Jan 2027".
export function eventWhen(event: Pick<EventView, "startsAt" | "endsAt">) {
  const sameDay = fmt(event.startsAt, { dateStyle: "short" }) === fmt(event.endsAt, { dateStyle: "short" });
  if (sameDay) {
    return `${fmt(event.startsAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${fmt(event.startsAt, { hour: "numeric", minute: "2-digit" })} – ${fmt(event.endsAt, { hour: "numeric", minute: "2-digit" })}`;
  }
  return `${fmt(event.startsAt, { day: "numeric", month: "short" })} – ${fmt(event.endsAt, { day: "numeric", month: "short", year: "numeric" })}`;
}

export const eventDay = (iso: string) => ({
  day: fmt(iso, { day: "numeric" }),
  month: fmt(iso, { month: "short" }),
});

export const PHASE_BADGE = {
  upcoming: { label: "Upcoming", className: "bg-sky-500 text-white" },
  live: { label: "Happening now", className: "bg-emerald-500 text-white" },
  ended: { label: "Ended", className: "bg-slate-700 text-white" },
} as const;

export function phaseBadge(event: EventView) {
  const phase = eventPhaseOf(event);
  if (phase === "ended" && event.results) return { label: "Results out", className: "bg-amber-500 text-white" };
  return PHASE_BADGE[phase];
}
