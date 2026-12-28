import { makerspaceDateKey, makerspaceTime, type FaultType, type Severity } from "@makershub/shared";
import { now } from "../../lib/clock.js";
import { getBookingSettings } from "../settings/settings.service.js";
import { TicketModel, type Ticket } from "../tickets/ticket.model.js";
import { workingHoursBetween } from "./engine/clock.js";
import type { RepairModelFeatures } from "./repair-model.js";

// The MakerSpace's repair history as training data for the research model's model (M3+M4), and the creation-time features
// both training and prediction use. Only what is known when a ticket is reported is a feature (no leakage):
// fault type, severity, hour, weekday, the backlog of open tickets and arrivals in the previous 24 hours.

const HOUR = 3_600_000;

export async function featuresAt(
  ticket: Pick<Ticket, "createdAt" | "faultType" | "severity">,
): Promise<RepairModelFeatures> {
  const created = ticket.createdAt;
  const [openTickets, arrivals24h] = await Promise.all([
    TicketModel.countDocuments({
      createdAt: { $lt: created },
      $or: [{ status: { $in: ["open", "in-progress"] } }, { resolvedAt: { $gt: created } }],
    }),
    TicketModel.countDocuments({ createdAt: { $gte: new Date(created.getTime() - 24 * HOUR), $lt: created } }),
  ]);
  return {
    faultType: (ticket.faultType ?? "OTHER") as FaultType,
    severity: (ticket.severity ?? "major") as Severity,
    reportedAt: created,
    openTickets,
    arrivals24h,
  };
}

export const REPAIR_HISTORY_COLUMNS = [
  "ticket_id",
  "created_at",
  "fault_type",
  "severity",
  "hour_of_day",
  "day_of_week",
  "is_weekend",
  "open_ticket_count",
  "arrivals_24h",
  "repair_hours",
  "observed",
] as const;

// One row per ticket with a known outcome: resolved (observed = 1, repair_hours = working hours to the first
// "resolved") or still open (observed = 0, censored at the working hours so far). Tickets closed without being
// resolved are left out.
export async function repairHistoryRows(): Promise<
  Array<Record<(typeof REPAIR_HISTORY_COLUMNS)[number], string | number>>
> {
  const settings = await getBookingSettings();
  const at = now();
  const tickets = await TicketModel.find({})
    .select("reference createdAt faultType severity status history")
    .sort({ createdAt: 1 });
  const rows = [];
  for (const t of tickets) {
    const resolvedAt = t.history.find((h) => h.action === "status" && h.to === "resolved")?.at ?? null;
    const open = t.status === "open" || t.status === "in-progress";
    if (!resolvedAt && !open) continue;
    const f = await featuresAt(t);
    const weekday = (new Date(`${makerspaceDateKey(f.reportedAt)}T00:00:00Z`).getUTCDay() + 6) % 7;
    rows.push({
      ticket_id: t.reference,
      created_at: f.reportedAt.toISOString(),
      fault_type: f.faultType,
      severity: f.severity,
      hour_of_day: Number(makerspaceTime(f.reportedAt).slice(0, 2)),
      day_of_week: weekday,
      is_weekend: weekday >= 5 ? 1 : 0,
      open_ticket_count: f.openTickets,
      arrivals_24h: f.arrivals24h,
      repair_hours: workingHoursBetween(t.createdAt, resolvedAt ?? at, settings),
      observed: resolvedAt ? 1 : 0,
    });
  }
  return rows;
}

export const toCsv = (rows: Array<Record<string, string | number>>) =>
  [REPAIR_HISTORY_COLUMNS.join(","), ...rows.map((r) => REPAIR_HISTORY_COLUMNS.map((c) => r[c]).join(","))].join("\n") +
  "\n";
