import { MAKERSPACE_TIME_ZONE, type EventView } from "@makershub/shared";
import type { CSSProperties } from "react";
import cmritLogo from "@/assets/cmrit-logo.png";
import { cn } from "@/lib/utils";

type PosterEvent = Pick<EventView, "title" | "type" | "startsAt" | "endsAt" | "venue">;

// Solid, institutional colours per kind of event (CMRIT blue and navy, a warm ivory, the logo's green, amber).
const THEMES: Record<string, { bg: string; fg: string; muted: string; shape: string; rule: string }> = {
  Hackathon: {
    bg: "#1f6fb0",
    fg: "#ffffff",
    muted: "rgb(255 255 255 / 0.78)",
    shape: "rgb(255 255 255 / 0.12)",
    rule: "rgb(255 255 255 / 0.35)",
  },
  Workshop: {
    bg: "#16325c",
    fg: "#ffffff",
    muted: "rgb(255 255 255 / 0.75)",
    shape: "rgb(255 255 255 / 0.09)",
    rule: "rgb(255 255 255 / 0.3)",
  },
  Talk: {
    bg: "#f3efe6",
    fg: "#14233d",
    muted: "rgb(20 35 61 / 0.7)",
    shape: "rgb(31 111 176 / 0.14)",
    rule: "rgb(20 35 61 / 0.25)",
  },
  Competition: {
    bg: "#3d6b1c",
    fg: "#ffffff",
    muted: "rgb(255 255 255 / 0.78)",
    shape: "rgb(255 255 255 / 0.12)",
    rule: "rgb(255 255 255 / 0.35)",
  },
  Bootcamp: {
    bg: "#1e293b",
    fg: "#ffffff",
    muted: "rgb(255 255 255 / 0.75)",
    shape: "rgb(255 255 255 / 0.08)",
    rule: "rgb(255 255 255 / 0.3)",
  },
  Meetup: {
    bg: "#b8691c",
    fg: "#ffffff",
    muted: "rgb(255 255 255 / 0.8)",
    shape: "rgb(255 255 255 / 0.14)",
    rule: "rgb(255 255 255 / 0.4)",
  },
  Other: {
    bg: "#1f6fb0",
    fg: "#ffffff",
    muted: "rgb(255 255 255 / 0.78)",
    shape: "rgb(255 255 255 / 0.12)",
    rule: "rgb(255 255 255 / 0.35)",
  },
};

const fmt = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: MAKERSPACE_TIME_ZONE, ...options });

// A clean, typographic poster drawn from the event's own details, used until the admin uploads a real poster.
// Text scales with the poster's shorter side (container units), so it fits cards and wide page banners alike.
export function EventPoster({ event, className }: { event: PosterEvent; className?: string }) {
  const theme = THEMES[event.type] ?? THEMES.Other!;
  const sameDay = fmt(event.startsAt, { dateStyle: "short" }) === fmt(event.endsAt, { dateStyle: "short" });
  const day = fmt(event.startsAt, { day: "numeric" });
  const month = fmt(event.startsAt, { month: "short" }).toUpperCase();
  const detail = sameDay
    ? `${fmt(event.startsAt, { weekday: "long" })} · ${fmt(event.startsAt, { hour: "numeric", minute: "2-digit" })}`
    : `until ${fmt(event.endsAt, { day: "numeric", month: "short" })}`;
  const size = (cqw: number): CSSProperties => ({ fontSize: `${(cqw / 0.75).toFixed(2)}cqmin` });

  return (
    <div
      className={cn("relative h-full w-full overflow-hidden", className)}
      style={{ containerType: "size", background: theme.bg, color: theme.fg }}
      role="img"
      aria-label={`${event.type}: ${event.title}`}
    >
      {/* One quiet geometric accent. */}
      <div
        className="absolute rounded-full"
        style={{ width: "78cqw", height: "78cqw", right: "-26cqw", top: "-30cqw", background: theme.shape }}
      />
      <div
        className="absolute rounded-full"
        style={{ width: "22cqw", height: "22cqw", right: "8cqw", top: "12cqw", border: `0.6cqw solid ${theme.rule}` }}
      />

      <div className="relative flex h-full flex-col justify-between" style={{ padding: "8.67cqmin" }}>
        <div className="flex items-center" style={{ gap: "3.2cqmin" }}>
          <span
            className="flex items-center justify-center rounded-[18%] bg-white"
            style={{ width: "12.0cqmin", height: "12.0cqmin" }}
          >
            <img
              src={cmritLogo}
              alt=""
              style={{ width: "10.13cqmin", height: "10.13cqmin" }}
              className="object-contain"
            />
          </span>
          <span className="font-semibold uppercase leading-tight" style={{ ...size(2.9), letterSpacing: "0.14em" }}>
            CMRIT
            <br />
            <span style={{ color: theme.muted }}>Incubation Centre</span>
          </span>
        </div>

        <div>
          <p className="font-semibold uppercase" style={{ ...size(3.2), letterSpacing: "0.2em", color: theme.muted }}>
            {event.type}
          </p>
          <p
            className="line-clamp-3 font-bold leading-[1.05]"
            style={{ ...size(8.6), marginTop: "2.13cqmin", letterSpacing: "-0.01em" }}
          >
            {event.title}
          </p>
        </div>

        <div
          className="flex items-end"
          style={{ gap: "5.33cqmin", borderTop: `0.47cqmin solid ${theme.rule}`, paddingTop: "4.8cqmin" }}
        >
          <div className="shrink-0 text-center leading-none">
            <p className="font-bold" style={size(10)}>
              {day}
            </p>
            <p className="font-semibold" style={{ ...size(3), letterSpacing: "0.18em", marginTop: "1.07cqmin" }}>
              {month}
            </p>
          </div>
          <div className="min-w-0 leading-snug" style={size(3.3)}>
            <p className="truncate font-semibold">{detail}</p>
            {event.venue && (
              <p className="truncate" style={{ color: theme.muted }}>
                {event.venue}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
