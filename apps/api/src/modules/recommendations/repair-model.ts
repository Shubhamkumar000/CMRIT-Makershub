import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makerspaceDateKey, makerspaceTime, type FaultType, type Severity } from "@makershub/shared";
import { InterpolatedQuantiles, type RepairDistribution } from "./engine/distribution.js";

// The research model's predictor (M3 LightGBM quantile regression on ln T, 19 levels, + M4 conformalized quantile regression)
// for the MakerSpace's own tickets. It is trained offline in Python on an export of the tickets
// (npm run export:repair-history → research/recommendation-engine/scripts/export_makershub_model.py) and saved as
// JSON next to the API. This file walks those trees in TypeScript; repair-model.test.ts checks the predictions equal
// LightGBM's own. With no artifact (or one trained on too few tickets) the engine uses the learned log-normal.

export const REPAIR_MODEL_SCHEMA = "makershub-repair-model/1";
// Below this many training tickets the per-type log-normal is the better predictor (research: learning helps only
// with enough data; a small MakerSpace sees tens of tickets a month).
export const MIN_MODEL_TICKETS = 200;

const DEFAULT_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../models/repair-time.json");

export type RepairModelFeatures = {
  faultType: FaultType;
  severity: Severity;
  reportedAt: Date;
  openTickets: number;
  arrivals24h: number;
};

// One LightGBM tree, flattened. Internal nodes 0..n-1; a child index < 0 is leaf ~child.
type Tree = {
  feature: number[];
  threshold: Array<number | number[]>; // number, or the category set of a categorical split
  categorical: boolean[];
  defaultLeft: boolean[];
  // LightGBM missing_type per node: "none" (NaN counts as 0), "zero" (0 and NaN take the default side), "nan".
  missing: Array<"none" | "zero" | "nan">;
  left: number[];
  right: number[];
  leaf: number[];
};

type Artifact = {
  schema: string;
  version: string;
  trainedOn: number;
  trainedAt: string;
  levels: number[];
  features: string[];
  // Ordinal encodings of the categorical features (index in the list = code; unknown → NaN, as in pandas).
  categories: Record<string, string[]>;
  models: Array<{ trees: Tree[] }>;
  // Conformal corrections in log space, applied to (level i, level j) pairs: lower −= c, upper += c.
  conformal: Array<{ lower: number; upper: number; correction: number }>;
};

function walk(tree: Tree, x: number[]): number {
  if (tree.feature.length === 0) return tree.leaf[0]!;
  let node = 0;
  for (;;) {
    const value = x[tree.feature[node]!]!;
    let goLeft: boolean;
    if (tree.categorical[node]) {
      // LightGBM: NaN, negative or unseen categories go right.
      const set = tree.threshold[node] as number[];
      goLeft = Number.isFinite(value) && value >= 0 && set.includes(value);
    } else {
      const missing = tree.missing[node];
      if (Number.isNaN(value)) {
        goLeft = missing === "none" ? 0 <= (tree.threshold[node] as number) : tree.defaultLeft[node]!;
      } else if (missing === "zero" && value === 0) {
        goLeft = tree.defaultLeft[node]!;
      } else {
        goLeft = value <= (tree.threshold[node] as number);
      }
    }
    const next = goLeft ? tree.left[node]! : tree.right[node]!;
    if (next < 0) return tree.leaf[~next]!;
    node = next;
  }
}

export type RepairModel = {
  version: string;
  trainedOn: number;
  rawQuantiles(features: RepairModelFeatures): number[];
  predict(features: RepairModelFeatures): RepairDistribution | null;
};

export function buildRepairModel(artifact: Artifact): RepairModel {
  if (artifact.schema !== REPAIR_MODEL_SCHEMA) throw new Error(`unsupported repair model schema ${artifact.schema}`);
  if (artifact.models.length !== artifact.levels.length) throw new Error("one model per quantile level expected");

  const encode = (features: RepairModelFeatures): number[] => {
    const time = makerspaceTime(features.reportedAt);
    const weekday = new Date(`${makerspaceDateKey(features.reportedAt)}T00:00:00Z`).getUTCDay();
    // pandas dayofweek: Monday = 0.
    const dayOfWeek = (weekday + 6) % 7;
    const values: Record<string, number> = {
      fault_type: artifact.categories.fault_type?.indexOf(features.faultType) ?? -1,
      severity: artifact.categories.severity?.indexOf(features.severity) ?? -1,
      hour_of_day: Number(time.slice(0, 2)),
      day_of_week: dayOfWeek,
      is_weekend: dayOfWeek >= 5 ? 1 : 0,
      open_ticket_count: features.openTickets,
      arrivals_24h: features.arrivals24h,
    };
    return artifact.features.map((name) => {
      const v = values[name];
      if (v === undefined) return NaN;
      return name in artifact.categories && v < 0 ? NaN : v;
    });
  };

  const rawQuantiles = (features: RepairModelFeatures) => {
    const x = encode(features);
    return artifact.models.map((m) => m.trees.reduce((sum, tree) => sum + walk(tree, x), 0));
  };

  return {
    version: artifact.version,
    trainedOn: artifact.trainedOn,
    rawQuantiles,
    predict(features) {
      const logQ = rawQuantiles(features);
      for (const { lower, upper, correction } of artifact.conformal) {
        logQ[lower] = logQ[lower]! - correction;
        logQ[upper] = logQ[upper]! + correction;
      }
      if (!logQ.every(Number.isFinite)) return null;
      return new InterpolatedQuantiles(
        artifact.levels,
        logQ.map((q) => Math.exp(q)),
      );
    },
  };
}

let cached: { path: string; model: RepairModel | null } | null = null;

// The exported model, if present and trained on enough tickets. Read once per process.
export async function loadRepairModel(file = process.env.REPAIR_MODEL_PATH || DEFAULT_PATH) {
  if (cached?.path === file) return cached.model;
  let model: RepairModel | null = null;
  if (existsSync(file)) {
    // Loaded here so the model code itself has no dependency on the app's configuration (tests use it directly).
    const { logger } = await import("../../lib/logger.js");
    try {
      const artifact = JSON.parse(readFileSync(file, "utf8")) as Artifact;
      if (artifact.trainedOn >= MIN_MODEL_TICKETS) model = buildRepairModel(artifact);
      else logger.info({ trainedOn: artifact.trainedOn }, "Repair model trained on too few tickets; not used");
    } catch (error) {
      logger.error({ err: error, file }, "Could not load the repair-time model; using learned estimates");
    }
  }
  cached = { path: file, model };
  return model;
}

export const resetRepairModelCache = () => {
  cached = null;
};
