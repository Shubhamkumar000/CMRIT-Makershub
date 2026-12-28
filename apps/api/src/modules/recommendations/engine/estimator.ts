import { normalPdf, ndtr } from "./normal.js";

// Learning repair times from the MakerSpace's own tickets, one fault type at a time.
//
// ln T ~ Normal(mu, sigma²), with a prior centred on the starting guess (the admin's typical hours and spread) worth
// PRIOR_STRENGTH tickets. Resolved tickets are exact observations; tickets still open after e working hours only tell
// us T > e. Ignoring them makes repairs look faster than they are (the research model's censoring result: readiness overstated
// by 15.7 points on D1), so they are used as right-censored observations through EM: each one is replaced by the
// expected value of ln T given ln T > ln e under the current fit, then the posterior is updated, until it settles.
//
// With no tickets the result is the starting guess; with many it is what the tickets show.

export const PRIOR_STRENGTH = 4;
const MIN_OBSERVED_HOURS = 0.05; // 3 minutes: a fix inside no working time still took some
const MIN_SIGMA = 0.15;
const MAX_SIGMA = 3;
const ITERATIONS = 60;

export type RepairObservation = { hours: number; resolved: boolean };
export type LearnedEstimate = { mu: number; sigma: number; resolved: number; open: number };

export function learnLogNormal(
  prior: { typicalHours: number; spread: number },
  observations: readonly RepairObservation[],
): LearnedEstimate {
  const mu0 = Math.log(prior.typicalHours);
  const s0 = prior.spread;
  const exact = observations.filter((o) => o.resolved).map((o) => Math.log(Math.max(o.hours, MIN_OBSERVED_HOURS)));
  const censored = observations
    .filter((o) => !o.resolved && o.hours >= MIN_OBSERVED_HOURS)
    .map((o) => Math.log(o.hours));
  const n = exact.length + censored.length;
  if (n === 0) return { mu: mu0, sigma: s0, resolved: 0, open: 0 };

  let mu = mu0;
  let sigma = s0;
  for (let i = 0; i < ITERATIONS; i += 1) {
    // E-step: sufficient statistics, with censored values replaced by truncated-normal moments.
    let sum = 0;
    let sumSq = 0;
    for (const x of exact) {
      sum += x;
      sumSq += x * x;
    }
    for (const c of censored) {
      const a = (c - mu) / sigma;
      const tail = Math.max(1 - ndtr(a), 1e-300);
      const lambda = normalPdf(a) / tail; // inverse Mills ratio
      const ex = mu + sigma * lambda;
      const ex2 = mu * mu + sigma * sigma + sigma * (c + mu) * lambda;
      sum += ex;
      sumSq += ex2;
    }
    // M-step: normal / scaled-inverse-chi² posterior (prior worth PRIOR_STRENGTH observations).
    const mean = sum / n;
    const ss = Math.max(0, sumSq - n * mean * mean);
    const k = PRIOR_STRENGTH;
    const nextMu = (k * mu0 + n * mean) / (k + n);
    const nextVar = (k * s0 * s0 + ss + ((k * n) / (k + n)) * (mean - mu0) ** 2) / (k + n);
    const nextSigma = Math.min(MAX_SIGMA, Math.max(MIN_SIGMA, Math.sqrt(nextVar)));
    const settled = Math.abs(nextMu - mu) < 1e-10 && Math.abs(nextSigma - sigma) < 1e-10;
    mu = nextMu;
    sigma = nextSigma;
    if (settled) break;
  }
  return { mu, sigma, resolved: exact.length, open: censored.length };
}
