import {
  FAULT_TYPE_INFO,
  FAULT_TYPES,
  type FaultType,
  type PredictorTier,
  type RepairEstimateView,
  type RepairEstimatesInput,
  type ScheduleSettings,
} from "@makershub/shared";
import type { Types } from "mongoose";
import { now } from "../../lib/clock.js";
import { getBookingSettings } from "../settings/settings.service.js";
import { SettingsModel } from "../settings/settings.model.js";
import { TicketModel } from "../tickets/ticket.model.js";
import { workingHoursBetween } from "./engine/clock.js";
import { LogNormal, type RepairDistribution } from "./engine/distribution.js";
import { learnLogNormal, type RepairObservation } from "./engine/estimator.js";
import { loadRepairModel, type RepairModelFeatures } from "./repair-model.js";

// Repair-time prediction for one fault type, in working hours. Three tiers, best available first:
//   model          – the research model's LightGBM quantile model + conformal calibration (M3+M4), once one has been trained
//                    on enough of the MakerSpace's own tickets and exported (see repair-model.ts);
//   learned        – a log-normal fitted to the MakerSpace's resolved and still-open tickets of that type, around the
//                    starting guess (estimator.ts);
//   starting_guess – the admin's typical repair time for the type (Settings → Repair estimates) while there is
//                    too little history (fewer than LEARNED_AFTER resolved tickets of the type).

export const LEARNED_AFTER = 3;
const HISTORY_DAYS = 730;
const ESTIMATES_ID = "repair_estimates";

export type Prediction = { dist: RepairDistribution; tier: PredictorTier; basis: number; version: string };

export async function getTypicalHours(): Promise<Record<FaultType, number>> {
  const doc = await SettingsModel.findById(ESTIMATES_ID).lean();
  const saved = (doc?.typicalHours ?? {}) as Partial<Record<FaultType, number>>;
  return Object.fromEntries(
    FAULT_TYPES.map((t) => [t, typeof saved[t] === "number" ? saved[t] : FAULT_TYPE_INFO[t].typicalHours]),
  ) as Record<FaultType, number>;
}

export async function setTypicalHours(input: RepairEstimatesInput, adminId: Types.ObjectId) {
  const current = await getTypicalHours();
  await SettingsModel.updateOne(
    { _id: ESTIMATES_ID },
    { $set: { typicalHours: { ...current, ...input.typicalHours }, updatedBy: adminId } },
    { upsert: true },
  );
}

// Repair observations per fault type: resolved tickets (time to the first "resolved", in working hours) and tickets
// still open (right-censored at the working hours so far). Tickets closed without being resolved (duplicates, not a
// fault) say nothing about repair time and are left out.
async function observationsByType(
  settings: ScheduleSettings,
  excludeTicketId: Types.ObjectId | null,
): Promise<Map<FaultType, RepairObservation[]>> {
  const at = now();
  const tickets = await TicketModel.find({
    createdAt: { $gte: new Date(at.getTime() - HISTORY_DAYS * 24 * 3_600_000) },
    ...(excludeTicketId ? { _id: { $ne: excludeTicketId } } : {}),
  })
    .select("faultType status createdAt history")
    .lean();
  const result = new Map<FaultType, RepairObservation[]>();
  for (const t of tickets) {
    const resolvedAt = t.history?.find((h) => h.action === "status" && h.to === "resolved")?.at ?? null;
    let observation: RepairObservation | null = null;
    if (resolvedAt) observation = { hours: workingHoursBetween(t.createdAt, resolvedAt, settings), resolved: true };
    else if (t.status === "open" || t.status === "in-progress") {
      observation = { hours: workingHoursBetween(t.createdAt, at, settings), resolved: false };
    }
    if (!observation) continue;
    const type = (t.faultType ?? "OTHER") as FaultType;
    result.set(type, [...(result.get(type) ?? []), observation]);
  }
  return result;
}

// One predictor per evaluation run: history and settings are read once and reused for every booking at risk.
export async function createPredictor(excludeTicketId: Types.ObjectId | null = null) {
  const settings = await getBookingSettings();
  const typical = await getTypicalHours();
  const history = await observationsByType(settings, excludeTicketId);
  const model = await loadRepairModel();

  const learned = (type: FaultType) => {
    const observations = history.get(type) ?? [];
    const fit = learnLogNormal({ typicalHours: typical[type], spread: FAULT_TYPE_INFO[type].spread }, observations);
    return { fit, dist: new LogNormal(fit.mu, fit.sigma) };
  };

  return {
    settings,
    predict(type: FaultType, features: RepairModelFeatures): Prediction {
      if (model) {
        const dist = model.predict(features);
        if (dist) return { dist, tier: "model", basis: model.trainedOn, version: model.version };
      }
      const { fit, dist } = learned(type);
      return {
        dist,
        tier: fit.resolved >= LEARNED_AFTER ? "learned" : "starting_guess",
        basis: fit.resolved,
        version: `lognormal-v1/${type}/${fit.resolved}r${fit.open}o`,
      };
    },
    estimates(): RepairEstimateView[] {
      return FAULT_TYPES.map((type) => {
        const { fit, dist } = learned(type);
        return {
          faultType: type,
          label: FAULT_TYPE_INFO[type].label,
          startingGuessHours: typical[type],
          resolvedCount: fit.resolved,
          openCount: fit.open,
          tier: fit.resolved >= LEARNED_AFTER ? "learned" : "starting_guess",
          median: dist.quantile(0.5),
          low: dist.quantile(0.1),
          high: dist.quantile(0.9),
        };
      });
    },
  };
}
export type Predictor = Awaited<ReturnType<typeof createPredictor>>;
