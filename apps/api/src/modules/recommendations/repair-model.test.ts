import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildRepairModel, type RepairModelFeatures } from "./repair-model.js";

// The exported LightGBM model, walked in TypeScript, must predict exactly what LightGBM predicts. Fixtures come from
// research/recommendation-engine/scripts/export_makershub_model.py --synthetic (a small model for this test only).
const read = (name: string) => JSON.parse(readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8"));
const artifact = read("repair-model.json");
const golden = read("repair-model.golden.json") as Array<{
  features: Omit<RepairModelFeatures, "reportedAt"> & { reportedAt: string };
  raw: number[];
}>;

describe("exported repair-time model", () => {
  const model = buildRepairModel(artifact);

  it("gives LightGBM's own quantiles (log working hours)", () => {
    for (const row of golden) {
      const raw = model.rawQuantiles({ ...row.features, reportedAt: new Date(row.features.reportedAt) });
      raw.forEach((v, i) => expect(Math.abs(v - row.raw[i]!)).toBeLessThan(1e-9));
    }
  });

  it("turns them into a calibrated distribution", () => {
    const dist = model.predict({ ...golden[0]!.features, reportedAt: new Date(golden[0]!.features.reportedAt) })!;
    expect(dist.quantile(0.05)).toBeLessThan(dist.quantile(0.5));
    expect(dist.quantile(0.5)).toBeLessThan(dist.quantile(0.95));
    expect(dist.cdf(dist.quantile(0.5))).toBeCloseTo(0.5, 6);
  });

  it("refuses an artifact it doesn't understand", () => {
    expect(() => buildRepairModel({ ...artifact, schema: "something-else" })).toThrow(/unsupported/);
  });
});
