# Makershub integration

The Makershub web platform runs this engine's decision layer in TypeScript inside its own API (see the platform's
`docs/decisions/0011-recommendation-engine.md`). This repository stays the reference implementation and the place
where models are trained. Two scripts connect the two:

| Script | What it does |
|---|---|
| `scripts/export_makershub_golden.py <out.json>` | Writes golden cases (Φ/Φ⁻¹, quantile→CDF and readiness, every expected cost, ranking and break-even) from this implementation. The platform's `engine.parity.test.ts` checks its port against them (|Δ| < 1e-9, same order). |
| `scripts/export_makershub_model.py <repair-history.csv> <repair-time.json>` | Trains M3 (LightGBM quantile, 19 levels, ln working hours) + M4 (split CQR) on the platform's exported tickets (`npm run export:repair-history`), split 60/15/25 by time, and exports the trees as JSON for the platform. `--synthetic N --golden g.json` makes a small test model with LightGBM's own predictions for the platform's `repair-model.test.ts`. |

What the platform does differently from this service, and why:
- **Working hours.** Repair time and the time left before a booking are counted in opening hours, because technicians work then.
- **Predictor.** Its default predictor is a censoring-aware log-normal per fault type, learned from its own tickets around an admin-set starting guess. The exported M3+M4 is used once trained on 200+ resolved tickets. The public datasets (D1/D2) are not used for live predictions: D2 lifecycles are days long and D1 categories are anonymised.
- **Degraded operation.** It has its own rules per fault type and severity (minor / major / unusable), and is never allowed for power faults.
- **Decisions.** Only move or reschedule ask the admin for a decision; wait and go ahead keep the booking as planned and are watched.
