# Architecture

This document records the architecture approved in Phase 1. It is the reference for keeping the
implementation aligned with the research design.

## Decision pipeline

```
Fault ticket ─▶ Feature builder ─▶ Repair-time prediction ─▶ P(room ready before booking)
                                                                        │
                           Candidate-room finder (hard constraints) ────┤
                                                                        ▼
                                                     Expected-cost decision engine
                                                     ├── REPAIR (wait)
                                                     ├── RELOCATE → room r   (one per feasible room)
                                                     ├── RESCHEDULE
                                                     └── PROCEED_DEGRADED    (only where rules allow)
                                                                        ▼
                                              Ranked recommendations + explanation
                                                                        ▼
                                                        Human / admin decision
```

## Two layers, strictly separated

| Layer | Question it answers | Must never |
|---|---|---|
| **Prediction** (`prediction/`) | "What is the distribution of repair time T? What is P(T ≤ available time)?" | look at rooms, costs or actions |
| **Decision** (`decision/`) | "Given that probability and the operational state, which action has the lowest expected disruption cost?" | import or know about any prediction model |

The only object that crosses the boundary is
`schemas.prediction.RepairTimePrediction` (plain data). `tests/test_architecture.py` enforces the
import rules automatically.

## Modules

| Module | Responsibility |
|---|---|
| `config.py` + `config/engine.toml` | Every tunable value, typed and validated; provenance-tagged (`[SPEC]`, `[ASSUMPTION]`, `[ENGINEERING]`) |
| `schemas/` | Pydantic contracts: request, response, prediction, feedback. Depend on nothing else in the package |
| `features/feature_builder.py` | Ticket + operational context → `FeatureVector` (only information available at ticket-creation time) |
| `prediction/base.py` | `RepairTimeDistribution`, `RepairTimeModel`, `DistributionCalibrator` interfaces |
| `prediction/distribution.py` | Model-agnostic readiness probability (incl. conditioning on elapsed time) and quantile → CDF interpolation |
| `prediction/<model>.py` | M1–M6 repair-time models, M7 category classifier |
| `prediction/predictor.py` | Model registry, fallback chain, calibration hook, summary into `RepairTimePrediction` |
| `rooms/candidate_finder.py` | Hard feasibility constraints; returns feasible rooms and every rejection reason |
| `prediction/preprocessing.py`, `prediction/ml_base.py` | Fitted feature encoders; artifact persistence with training signatures |
| `prediction/category_classifier.py` | M7 auxiliary description classifier (fills a missing category only) |
| `decision/base.py` | Decision-layer types (`DecisionContext`, `Decision`), interface, deterministic `rank_actions` |
| `decision/cost_model.py` | Pure cost formulas from config |
| `decision/action_scorer.py` | Expected cost of each action, with a cost breakdown |
| `decision/decision_engine.py` | `DecisionEngine` interface, deterministic ranking, break-even probability |
| `decision/reevaluation.py` | Re-run with new state/time; summarise what changed |
| `explanation/explanation_generator.py` | Deterministic template text built only from computed values |
| `service/recommendation_service.py` | Orchestration; the single entry point for the API, CLI and future simulation |
| `service/feedback_store.py` | Optional JSON Lines feedback log |
| `data/synthetic.py`, `data/loader.py` | Synthetic data generator; loading, validation, cleaning, temporal split |
| `training.py`, `evaluation/` | Training pipeline; metrics, evaluation report, figures |
| `demo.py` | CLI demo (`python -m recommendation_engine`) |
| `api/` | Thin FastAPI layer: HTTP, request id, error envelope, status codes |

## Readiness probability

`T` = repair duration from ticket creation, `e` = hours already elapsed, `L` = hours until booking.

* unconditional: `p = P(T ≤ e + L)`
* conditional on the repair not being finished yet (default, `condition_on_elapsed = true`):
  `p = [F(e+L) − F(e)] / [1 − F(e)]`

Both equal the research definition `P(T ≤ L)` at `e = 0`. If `1 − F(e)` is numerically zero the
engine returns `p = 0` (conservative) and attaches a warning.

## Models

M1 per-category baseline · M2 decision tree (comparison) · M3 LightGBM quantile (primary) ·
M4 MAPIE conformal calibration of M3 · M5 NGBoost (log-normal) · M6 random survival forest
(experimental) · M7 TF-IDF category classifier (auxiliary). See `docs/research_mapping.md`.

## Model fallback

`[prediction].fallback_chain` (default `lightgbm_quantile → ngboost → per_category_baseline`) is
tried in order. Load failures (missing artifact, import error such as a missing `libomp`) and
prediction-time exceptions both fall through to the next model. Every response reports
`model_requested`, `model_used`, `fallback_used` and `fallback_reason`. If every model fails, the
request fails with `MODEL_UNAVAILABLE`; the engine never invents a distribution.

## Determinism

Given the same request (including `evaluation_time`), model artifacts and configuration, the output
is identical: ranking ties are broken by the configured action order and then by `room_id`; list
fields are normalised and sorted; seeds come from `[reproducibility].random_seed`.

## Time convention

Naive timestamps are facility-local time. Timezone-aware timestamps are converted to UTC. A request
must not mix the two (`MIXED_TIMEZONES`).

## Human in the loop

Every response carries `requires_human_approval: true`. The engine never executes room changes,
cancellations, rescheduling or ticket closure. It is stateless: the calling application owns all
state and sends the current state on each call (including re-evaluation).
