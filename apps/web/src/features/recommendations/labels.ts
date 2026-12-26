import {
  ACTION_LABELS,
  BOOKING_PURPOSE_LABELS,
  type BookingPurpose,
  type PredictorTier,
  type RecommendationStatus,
  type RecommendationView,
  type ScoredAction,
} from "@makershub/shared";

export const STATUS_STYLES: Record<RecommendationStatus, { label: string; className: string }> = {
  needs_decision: { label: "Decision needed", className: "border-amber-300 bg-amber-50 text-amber-800" },
  monitoring: { label: "Watching", className: "border-sky-200 bg-sky-50 text-sky-800" },
  closed: { label: "Settled", className: "border-border bg-muted text-muted-foreground" },
};

// "Move to Room B", "Wait for the repair", ...
export const actionText = (a: Pick<ScoredAction, "action" | "target">) =>
  a.action === "move" && a.target ? `Move to ${a.target.name}` : ACTION_LABELS[a.action];

export const purposeText = (purpose: RecommendationView["subject"]["purpose"]) =>
  purpose === "event"
    ? "Event"
    : purpose === "machine_use"
      ? "Machine booking"
      : BOOKING_PURPOSE_LABELS[purpose as BookingPurpose];

export const tierText = (tier: PredictorTier, basis: number) =>
  tier === "model"
    ? `Trained repair-time model (${basis} past repairs)`
    : tier === "learned"
      ? `Learned from ${basis} past repair${basis === 1 ? "" : "s"} of this kind`
      : basis > 0
        ? `Starting guess, adjusted by ${basis} past repair${basis === 1 ? "" : "s"}`
        : "Starting guess for this kind of fault (no past repairs yet)";

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export function hoursText(hours: number): string {
  if (hours < 1) return `${Math.max(5, Math.round((hours * 60) / 5) * 5)} min`;
  if (hours < 10) return `${Math.round(hours * 2) / 2} h`;
  return `${Math.round(hours)} h`;
}

// The readiness colour: green when a repair in time is likely, amber when it's a toss-up, red when unlikely.
export const chanceTone = (p: number) =>
  p >= 0.75 ? "text-emerald-600" : p >= 0.4 ? "text-amber-600" : "text-rose-600";
