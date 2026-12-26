import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decide } from "./decide.js";
import { InterpolatedQuantiles, readiness } from "./distribution.js";
import { ndtr, ndtri } from "./normal.js";

// The TypeScript engine must give the same numbers as the research implementation (Python). The fixture is written
// by research/recommendation-engine/scripts/export_makershub_golden.py from random inputs.
type Golden = {
  normal: { ndtr: Array<[number, number]>; ndtri: Array<[number, number]> };
  distributions: Array<{
    levels: number[];
    values: number[];
    cdf: Array<[number, number]>;
    quantile: Array<[number, number]>;
    readiness: Array<[number, number, number]>;
  }>;
  decisions: Array<{
    input: {
      p: number;
      importance: number;
      attendees: number;
      hoursUntilStart: number;
      faultFloor: number | null;
      candidates: Array<{ id: string; name: string; seats: number; floor: number | null }>;
    };
    expected: { ranked: Array<{ action: string; target: string | null; cost: number }>; breakEven: number | null };
  }>;
};
const golden = JSON.parse(readFileSync(new URL("./__fixtures__/golden.json", import.meta.url), "utf8")) as Golden;

const close = (actual: number, expected: number, tol = 1e-9) => {
  const scale = Math.max(1, Math.abs(expected));
  expect(Math.abs(actual - expected) / scale).toBeLessThan(tol);
};

describe("parity with the research engine", () => {
  it("normal distribution matches scipy", () => {
    for (const [x, y] of golden.normal.ndtr) close(ndtr(x), y, 1e-13);
    for (const [p, x] of golden.normal.ndtri) close(ndtri(p), x, 1e-12);
  });

  it("quantile → CDF reconstruction and readiness match (eq. 1, 3, 8)", () => {
    for (const c of golden.distributions) {
      const dist = new InterpolatedQuantiles(c.levels, c.values);
      for (const [t, f] of c.cdf) close(dist.cdf(t), f);
      for (const [tau, q] of c.quantile) close(dist.quantile(tau), q);
      for (const [left, elapsed, p] of c.readiness) close(readiness(dist, left, elapsed).probability, p);
    }
  });

  it("expected costs, ranking and break-even match (eq. 4–7)", () => {
    for (const { input, expected } of golden.decisions) {
      const result = decide({
        probabilityReady: input.p,
        resolved: false,
        hoursUntilStart: input.hoursUntilStart,
        importance: input.importance,
        attendees: input.attendees,
        needs: [],
        // Power faults never allow "go ahead", as in the generated cases.
        fault: { type: "POWER", severity: "unusable" },
        faultFloor: input.faultFloor,
        candidates: input.candidates,
        rejected: [],
      });
      expect(result.actions.map((a) => [a.action, a.target?.id ?? null])).toEqual(
        expected.ranked.map((r) => [r.action, r.target]),
      );
      result.actions.forEach((a, i) => close(a.expectedCost, expected.ranked[i]!.cost));
      if (expected.breakEven === null) expect(result.breakEven).toBeNull();
      else close(result.breakEven!, expected.breakEven);
    }
  });
});
