import { ndtr, ndtri } from "./normal.js";

// Repair-time distributions, in working hours, and the readiness probability built on them. A line-by-line port of
// the research engine's prediction/distribution.py (research model, eq. 1, 3 and 8); engine.parity.test.ts checks the two
// agree.

export interface RepairDistribution {
  cdf(hours: number): number;
  quantile(tau: number): number;
}

const MIN_HOURS = 0.01; // repair times are floored before logs (36 s)
const MIN_LOG_SPREAD = 1e-3; // tail spread when all quantiles coincide
const DEGENERATE_SURVIVAL = 1e-9;

const clip01 = (v: number) => Math.min(1, Math.max(0, v));

// ln T ~ Normal(mu, sigma²).
export class LogNormal implements RepairDistribution {
  constructor(
    readonly mu: number,
    readonly sigma: number,
  ) {
    if (!Number.isFinite(mu) || !Number.isFinite(sigma) || sigma <= 0) {
      throw new Error(`invalid log-normal parameters mu=${mu}, sigma=${sigma}`);
    }
  }
  cdf(hours: number) {
    return hours <= 0 ? 0 : ndtr((Math.log(hours) - this.mu) / this.sigma);
  }
  quantile(tau: number) {
    return Math.exp(this.mu + this.sigma * ndtri(tau));
  }
}

// Linear interpolation of y over increasing x, clamped at the ends (numpy.interp).
function interp(x: number, xs: readonly number[], ys: readonly number[]): number {
  if (x <= xs[0]!) return ys[0]!;
  const last = xs.length - 1;
  if (x >= xs[last]!) return ys[last]!;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! <= x) lo = mid;
    else hi = mid;
  }
  const x0 = xs[lo]!;
  const x1 = xs[hi]!;
  return ys[lo]! + ((ys[hi]! - ys[lo]!) * (x - x0)) / (x1 - x0);
}

// A continuous distribution rebuilt from predicted quantiles (research model, eq. 3): sorted (rearrangement), log-linear
// between neighbouring quantiles, log-normal tails matched at the outermost levels.
export class InterpolatedQuantiles implements RepairDistribution {
  readonly levels: number[];
  readonly values: number[];
  readonly sigma: number;
  private readonly logQ: number[];
  private readonly z: number[];
  private readonly cdfX: number[] = [];
  private readonly cdfTau: number[] = [];

  constructor(levels: readonly number[], values: readonly number[]) {
    if (levels.length < 2 || levels.length !== values.length) throw new Error("need matching quantile levels");
    this.levels = [...levels];
    this.values = [...values].sort((a, b) => a - b).map((v) => Math.max(v, MIN_HOURS));
    this.logQ = this.values.map(Math.log);
    this.z = this.levels.map(ndtri);
    const last = this.levels.length - 1;
    const spread = (this.logQ[last]! - this.logQ[0]!) / (this.z[last]! - this.z[0]!);
    this.sigma = Math.max(spread, MIN_LOG_SPREAD);
    // Tied values collapse to one knot carrying the highest level (right-continuity).
    this.logQ.forEach((logQ, i) => {
      const n = this.cdfX.length;
      if (n > 0 && logQ <= this.cdfX[n - 1]!) this.cdfTau[n - 1] = this.levels[i]!;
      else {
        this.cdfX.push(logQ);
        this.cdfTau.push(this.levels[i]!);
      }
    });
  }

  cdf(hours: number) {
    if (hours <= 0) return 0;
    const logT = Math.log(hours);
    const last = this.logQ.length - 1;
    if (logT < this.logQ[0]!) return ndtr(this.z[0]! + (logT - this.logQ[0]!) / this.sigma);
    if (logT > this.logQ[last]!) return ndtr(this.z[last]! + (logT - this.logQ[last]!) / this.sigma);
    if (this.cdfX.length === 1) return this.cdfTau[0]!;
    return interp(logT, this.cdfX, this.cdfTau);
  }

  quantile(tau: number) {
    const last = this.levels.length - 1;
    if (tau < this.levels[0]!) return Math.exp(this.logQ[0]! + (ndtri(tau) - this.z[0]!) * this.sigma);
    if (tau > this.levels[last]!) return Math.exp(this.logQ[last]! + (ndtri(tau) - this.z[last]!) * this.sigma);
    return Math.exp(interp(tau, this.levels, this.logQ));
  }
}

export type Readiness = { probability: number; conditioned: boolean; degenerate: boolean };

// p = P(T ≤ e + L | T > e): the repair has been under way for e working hours and L working hours remain before the
// booking starts (eq. 1 conditioned by eq. 8). 0 once the booking has started.
export function readiness(dist: RepairDistribution, hoursLeft: number, elapsed = 0): Readiness {
  const conditioned = elapsed > 0;
  if (hoursLeft <= 0) return { probability: 0, conditioned, degenerate: false };
  const fReady = dist.cdf(elapsed + hoursLeft);
  if (!conditioned) return { probability: clip01(fReady), conditioned: false, degenerate: false };
  const fElapsed = dist.cdf(elapsed);
  const survival = 1 - fElapsed;
  if (survival <= DEGENERATE_SURVIVAL) return { probability: 0, conditioned: true, degenerate: true };
  return { probability: clip01((fReady - fElapsed) / survival), conditioned: true, degenerate: false };
}

// The remaining repair time at level tau, given e working hours already spent: solve F(t) = F(e) + tau·(1 − F(e)).
export function remainingQuantile(dist: RepairDistribution, tau: number, elapsed = 0): number {
  if (elapsed <= 0) return dist.quantile(tau);
  const fElapsed = dist.cdf(elapsed);
  const target = fElapsed + tau * (1 - fElapsed);
  if (target >= 1 - 1e-12) return dist.quantile(0.999) - elapsed;
  return Math.max(0, dist.quantile(target) - elapsed);
}
