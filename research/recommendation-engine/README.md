# Recommendation Engine

**Decision support for faulted, booked facilities.** When a fault occurs in a shared room that
already has an upcoming booking, should the organisation **wait for the repair**, **relocate** the
booking, **reschedule** it, or **proceed with degraded functionality**?

The engine predicts the *distribution* of the repair time (not a single ETA), derives the
probability that the room is ready before the booking, finds feasible alternative rooms, and ranks
every action by expected disruption cost. It **recommends only**; a human administrator decides.

> **The current cost parameters are prototype assumptions and require calibration against real
> operational data.**
>
> **Demonstration data are synthetic unless explicitly identified otherwise.** All data in
> `data/sample/` and `examples/` are generated (see `data/sample/README.md`); nothing comes from
> any real organisation.

---

## Contents

1. [Project overview](#1-project-overview) · 2. [Research motivation](#2-research-motivation) ·
3. [Architecture](#3-architecture) · 4. [Installation](#4-installation) ·
5. [Repository structure](#5-repository-structure) · 6. [Configuration](#6-configuration) ·
7. [Sample data](#7-sample-data) · 8. [Model training](#8-model-training) ·
9. [Running the API](#9-running-the-api) · 10. [Running the demo](#10-running-the-demo) ·
11. [API examples](#11-api-examples) · 12. [Testing](#12-testing) ·
13. [Model descriptions](#13-model-descriptions) · 14. [Decision logic](#14-decision-logic) ·
15. [Limitations](#15-limitations) · 16. [Integration instructions](#16-integration-instructions) ·
17. [Research reproducibility notes](#17-research-reproducibility-notes)

---

## 1. Project overview

* Standalone Python service: CLI demo + FastAPI HTTP API. No database, no external services, no
  LLM. Everything needed to run it is in this repository.
* Input: a fault ticket, the affected booking, candidate rooms and the operational context.
* Output: repair-time prediction (quantiles + readiness probability), feasible rooms (and why the
  others were rejected), expected cost of every feasible action, the ranked list, and a
  deterministic explanation.
* Seven research models (M1–M7) behind one predictor interface, with a controlled, reported
  fallback chain.

## 2. Research motivation

Facility managers typically decide on a single repair estimate ("the technician says two hours").
But repair times are highly uncertain and right-skewed: the same fault can take 30 minutes or,
if it misses the working day, 20 hours. Treating the estimate as certain leads to waiting when a
move would have been safer, or moving when waiting was fine.

This engine separates the two questions:

1. **Prediction** — *given the fault, what is the distribution of the repair time?* →
   `P(T ≤ available time)`.
2. **Decision** — *given that uncertainty and the operational state, which action has the lowest
   expected disruption cost?*

The ML models never choose the action; the decision layer never looks at a model.

## 3. Architecture

```
Fault ticket ─▶ Feature builder ─▶ Repair-time prediction ─▶ P(room ready before booking)
                                   (M3 LightGBM + M4 conformal;           │
                                    fallback M5 NGBoost → M1 baseline)    │
                    Candidate-room finder (hard constraints) ─────────────┤
                                                                          ▼
                                                        Expected-cost decision engine
                                                        ├── REPAIR in place
                                                        ├── RELOCATE → room (each feasible room)
                                                        ├── RESCHEDULE
                                                        └── PROCEED_DEGRADED (rule-gated)
                                                                          ▼
                                              Ranked recommendations + explanation
                                                                          ▼
                                                         Human / admin decision
```

| Layer | Package | Responsibility |
|---|---|---|
| Contracts | `schemas/` | Pydantic request/response models |
| Features | `features/` | Ticket + context → model features (same code for training and serving) |
| **Prediction** | `prediction/` | Repair-time distributions, readiness, fallback, calibration |
| Rooms | `rooms/` | Hard-constraint filtering |
| **Decision** | `decision/` | Cost formulas, action scoring, ranking, re-evaluation summary |
| Explanation | `explanation/` | Deterministic text from computed values |
| Service | `service/` | Orchestration; single entry point for API, CLI, simulation |
| API | `api/` | Thin FastAPI layer |

`tests/test_architecture.py` enforces the boundaries (e.g. `decision/` may not import `prediction/`)
and checks that no LLM library is used. More in [`docs/architecture.md`](docs/architecture.md).

## 4. Installation

Requires **Python 3.11+** (developed on 3.12).

```bash
git clone <repo>
cd recommendation-engine
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt          # pinned versions; also installs this package (editable)
```

**LightGBM on macOS** needs the OpenMP runtime: `brew install libomp`. If Homebrew is not an
option, build the same pinned LightGBM without OpenMP (single-threaded, no system library):

```bash
pip install cmake ninja
pip install --force-reinstall --no-deps --no-binary lightgbm \
    --config-settings=cmake.define.USE_OPENMP=OFF lightgbm==4.7.0
```

Without either, everything still works: LightGBM is reported as unavailable and the engine falls
back to NGBoost / the baseline, saying so in every response.

Optional developer tools: `pip install -r requirements-dev.txt` (ruff, mypy).

## 5. Repository structure

```
recommendation-engine/
├── README.md  requirements.txt  requirements-dev.txt  pyproject.toml  .env.example  .gitignore
├── config/engine.toml              every cost weight, rule, model choice, seed and path
├── data/sample/                    SYNTHETIC data (historical tickets, demo tickets, bookings)
├── models/                         trained artifacts (generated; git-ignored)
├── results/                        metrics, reports, plots, feedback log (generated; git-ignored)
├── docs/
│   ├── integration.md              contract for the existing application  ← start here to integrate
│   ├── research_mapping.md         research concept → code
│   ├── cost_model.md               formulas, weights and every assumption
│   ├── architecture.md
│   └── schemas/*.schema.json       exact JSON Schemas of the API
├── src/recommendation_engine/
│   ├── config.py  demo.py  training.py  __main__.py
│   ├── schemas/        ticket, booking, facility, features, prediction, recommendation, feedback, system
│   ├── data/           synthetic generator, loader (validation, cleaning, temporal split)
│   ├── features/       feature_builder
│   ├── prediction/     base, distribution, predictor, factory, preprocessing, ml_base,
│   │                   baseline (M1), decision_tree (M2), lightgbm_quantile (M3), conformal (M4),
│   │                   ngboost_model (M5), survival_model (M6), category_classifier (M7)
│   ├── rooms/          candidate_finder
│   ├── decision/       base, cost_model, action_scorer, decision_engine, reevaluation
│   ├── explanation/    explanation_generator
│   ├── evaluation/     metrics, evaluate, plots
│   ├── service/        recommendation_service, feedback_store
│   └── utils/          logging, validation
├── api/                main.py, errors.py, dependencies.py, routes/{system,recommendations}.py
├── scripts/            generate_sample_data, train_models, evaluate_models, run_demo, export_schemas
├── tests/              19 test modules (unit, integration, API, end-to-end, architecture)
└── examples/           sample request/response payloads (SYNTHETIC)
```

## 6. Configuration

All tunable values live in [`config/engine.toml`](config/engine.toml), loaded and validated by
`config.py` (unknown keys, impossible values or unknown model names fail at start-up). Each value is
tagged **[SPEC]** (research specification), **[ASSUMPTION]** (placeholder requiring calibration) or
**[ENGINEERING]**.

| Section | Contents |
|---|---|
| `[costs.*]`, `[event_importance]` | Cost weights and importance mapping (see `docs/cost_model.md`) |
| `[degraded.*]`, `[category_equipment]` | When PROCEED_DEGRADED is allowed and its impact |
| `[prediction]` | Primary model, fallback chain, calibration on/off, quantile levels, elapsed-time conditioning |
| `[classifier]` | Enable M7; minimum confidence to fill a missing category |
| `[features]`, `[split]`, `[evaluation]` | Feature columns; 60/15/25 temporal split; Brier horizons |
| `[time]`, `[reevaluation]` | Short-notice threshold, decision horizon, facility timezone; suggested re-evaluation interval |
| `[models.*]` | Hyper-parameters |
| `[reproducibility]` | `random_seed` (42) used by every stochastic component |
| `[paths]`, `[feedback]`, `[logging]` | Artifact/result/data paths (relative to the repo), feedback log, log level |

Environment overrides (prefix `RECENGINE_`, or a `.env` file — see `.env.example`):
`RECENGINE_CONFIG_PATH`, `RECENGINE_PROJECT_ROOT`, `RECENGINE_MODELS_DIR`, `RECENGINE_LOG_LEVEL`.

## 7. Sample data

`python scripts/generate_sample_data.py` regenerates, deterministically (seed 42):

* `data/sample/historical_tickets.csv` — 2,000 SYNTHETIC repair tickets (Jan 2025 – Aug 2026),
  9 fault categories, severities 1–5, 6.4 % right-censored.
* `data/sample/demo_tickets.json` — 40 tickets on the demo date; `bookings.json` — 15 bookings.
* `examples/sample_*.json` — the specification's example (ticket T001, booking B001, 10 rooms).

The generating process (log-normal repair times with category, severity, priority, workload,
drift and out-of-hours effects) is documented in `src/recommendation_engine/data/synthetic.py`.
A test verifies the committed files equal the generator output.

## 8. Model training

```bash
python scripts/train_models.py          # ~15 s on a laptop
python scripts/evaluate_models.py       # re-evaluate saved artifacts
```

Steps: load → validate columns → clean (every dropped row counted) → build features → **temporal
split: oldest 60 % train, next 15 % calibration, newest 25 % test** (never random, to avoid
temporal leakage) → train M1, M2, M3, M5, M6, M7 on train; fit M4 on calibration → save to
`models/` → evaluate on test → write `results/metrics.json`, `metrics.md`,
`training_report.json`, `decision_tree_rules.txt`, `plots/`.

Test-split results on the synthetic data (default config, seed 42):

| Model | Pinball (mean) | MAE median (h) | 80 % cov. | 80 % width (h) | 50 % cov. | Brier @4h | CRPS (h) | C-index |
|---|---|---|---|---|---|---|---|---|
| M1 per_category_baseline | 3.819 | 9.48 | 0.757 | 34.54 | 0.456 | 0.234 | 7.31 | 0.594 |
| M2 decision_tree | 2.746 | 7.37 | 0.761 | 21.43 | 0.447 | 0.181 | 5.26 | 0.685 |
| M3 lightgbm_quantile | **2.187** | **5.79** | 0.681 | 15.59 | 0.390 | 0.145 | **4.19** | **0.767** |
| M5 ngboost | 2.900 | 7.65 | 0.607 | 17.69 | 0.321 | 0.160 | 5.57 | 0.748 |
| M6 random_survival_forest | 2.568 | 7.06 | 0.820 | 25.55 | **0.531** | 0.168 | NOT AVAILABLE | 0.684 |
| **M3 + M4 conformal** | 2.193 | **5.79** | **0.829** | 18.94 | 0.523 | **0.144** | 4.21 | **0.767** |

Pinball loss is averaged over the 19 quantile levels 0.05, 0.10, …, 0.95.

M7 classifier: accuracy 0.944, macro-F1 0.946; 92 % of predictions reach the 0.6 confidence
threshold, all of them correct. **These numbers validate the pipeline on synthetic data; they are
not evidence of real-world accuracy.** CRPS is NOT AVAILABLE for M6 because its survival curve does
not reach 1 (censored tail).

**Training on your own data:** provide a CSV with the columns listed in
`data/loader.py::REQUIRED_COLUMNS` (`ticket_id, created_at, category, subcategory, severity,
priority, description, room_id, open_ticket_count, technicians_available, repair_hours, observed`)
and point `[paths].training_data_file` at it.

## 9. Running the API

```bash
uvicorn api.main:app --reload            # http://127.0.0.1:8000, docs at /docs
```

| Endpoint | Purpose |
|---|---|
| `GET /health` | `healthy` if any model in the fallback chain can serve; reports the active model |
| `GET /models` | Availability of all models, the calibration layer and the classifier |
| `POST /recommendations` | Recommendation |
| `POST /recommendations/reevaluate` | Re-run on the current state at `current_time`; explains changes |
| `POST /recommendations/feedback` | Optional administrator feedback (JSON Lines, no database) |

Authentication is **not implemented** in the standalone version (see `docs/integration.md`).

## 10. Running the demo

```bash
python scripts/run_demo.py               # or: python -m recommendation_engine
python -m recommendation_engine --json   # raw response
python -m recommendation_engine --demo-set   # all 40 synthetic demo tickets, one line each
python -m recommendation_engine --request my_request.json   # your own input
python scripts/run_samples.py                # 9 ready-made situations in my_requests/
```

`my_requests/` holds one sample file per situation (relocate, repair, proceed degraded,
reschedule, resolved ticket, missing category, short notice, busy rooms, input error); see
`my_requests/README.md`.

Output (trained models present; abridged):

```
Repair-time model: LightGBM Quantile Regression (M3)
Median repair time: 1.5 hours        90th percentile: 5.2 hours
Time until booking: 4.0 hours        Probability of readiness: 86%
Feasible alternative rooms: ROOM_B, ROOM_C
1. RELOCATE -> ROOM_C  2.02   2. RELOCATE -> ROOM_B  2.97   3. REPAIR IN PLACE  4.18   4. RESCHEDULE  20.00
Break-even readiness probability: 93%
Reason: ... Under the current prototype cost weights, relocating to ROOM_C has the lowest
expected disruption cost (2.02), compared with relocating to ROOM_B (2.97). Waiting for the repair
would only be cheaper than the best alternative if the readiness probability exceeded 93%. ...
```

## 11. API examples

```bash
curl -s localhost:8000/health
curl -s -X POST localhost:8000/recommendations \
     -H 'Content-Type: application/json' -d @examples/sample_request.json
curl -s -X POST localhost:8000/recommendations/reevaluate \
     -H 'Content-Type: application/json' -d @examples/sample_reevaluate_request.json
curl -s -X POST localhost:8000/recommendations/feedback \
     -H 'Content-Type: application/json' -d @examples/sample_feedback.json
```

Full responses: `examples/sample_response.json`, `examples/sample_reevaluate_response.json`.
Errors use `{"status": "ERROR", "error": {"code", "message", "details"}}` (400 for invalid input,
503 if no model at all, 500 for unexpected failures); see `examples/sample_error.json`.

## 12. Testing

```bash
pytest                    # 350+ tests, ~6 s
ruff check . && mypy      # lint + type checks (requirements-dev.txt)
```

Coverage includes: schemas and validation; configuration; quantile→CDF maths; each model
(training, persistence, determinism, valid outputs); conformal corrections reproducing MAPIE;
fallback on missing artifacts and on library import failure; candidate constraints; every cost
formula against hand-computed values; decision engine (selection, infeasible rooms, degraded rules,
resolved tickets, ties); re-evaluation (time, availability, status, booking, workload); API
endpoints and error codes; end-to-end; schema drift; architecture boundaries. Tests never depend on
the contents of `models/` (they train small models into a temporary directory).

## 13. Model descriptions

| ID | Model | Output | Role |
|---|---|---|---|
| M1 | Per-category empirical quantiles (`prediction/baseline.py`) | 19 quantiles → interpolated distribution | Final fallback; no ML dependency |
| M2 | Depth-3 decision tree on log repair time; leaf quantiles (`decision_tree.py`) | Leaf distribution; printable rules | Interpretable comparison |
| M3 | LightGBM quantile regression at 0.05, 0.10, …, 0.95 on log hours (`lightgbm_quantile.py`) | 19 quantiles → interpolated distribution | **Primary** |
| M4 | MAPIE conformalized quantile regression on the calibration split (`conformal.py`) | Calibrated interval edges for M3 | Calibration layer, not a separate model |
| M5 | NGBoost, log-normal (`ngboost_model.py`) | Exact CDF | Fallback / comparison |
| M6 | Random Survival Forest using censored tickets (`survival_model.py`) | Survival curve | **Experimental**; not validated on live censored data |
| M7 | TF-IDF + logistic regression on the description (`category_classifier.py`) | Category + confidence | Auxiliary: only fills a missing category |

Readiness from quantiles: sorted quantiles (rearrangement), log-linear interpolation between them,
log-normal tails matched at the outer quantiles. Once a ticket has been open `e` hours:
`p = P(T ≤ e + L │ T > e)`.

## 14. Decision logic

For readiness `p`: **REPAIR** `(1 − p)·C_fallback` · **RELOCATE** `C_relocate(room)` per feasible
room · **RESCHEDULE** `C_reschedule` · **PROCEED_DEGRADED** `(1 − p)·impact·C_fail` only where the
configured rules allow it. Hard constraints for rooms: active, not the affected room, free for the
whole booking, enough capacity, all required equipment. All actions are returned, ranked; ties are
broken deterministically. Formulas, weights and assumptions: [`docs/cost_model.md`](docs/cost_model.md).

## 15. Limitations

* **Cost weights and `q` are uncalibrated prototype assumptions**; they dominate which action wins
  (with the defaults, waiting wins only when readiness exceeds ~90 %).
* **All data are synthetic.** Model rankings and metrics show the pipeline works; they do not
  predict performance on any real facility. Retrain on real data before use.
* M6 (survival forest) is experimental; synthetic censoring (administrative closure) is simpler
  than real censoring. Its survival curve is not identified beyond the last observed time.
* Quantile models M1–M3 are trained on resolved tickets only (censored tickets are excluded), which
  can bias their quantiles low.
* Workload features describe the context at ticket creation; the live request supplies the
  *current* context, which is an approximation when re-evaluating hours later.
* No authentication, no database, no scheduler: these belong to the integrating application.
* Single-process model cache; run multiple uvicorn workers for concurrency.

## 16. Integration instructions

Read [`docs/integration.md`](docs/integration.md). In short: the existing application sends
`POST /recommendations` with the ticket, booking, candidate rooms (with existing reservations) and
context; shows the recommended action, alternatives, explanation and warnings to an administrator;
executes the administrator's decision itself; and calls `POST /recommendations/reevaluate` when
something changes. The engine never accesses the application's database and has no dependency on
its code. Exact JSON Schemas are in [`docs/schemas/`](docs/schemas/).

## 17. Research reproducibility notes

* **Deterministic:** same request (including `evaluation_time`) + same artifacts + same config →
  same response and same `recommendation_id` (content hash). Tested.
* **Seeds:** `[reproducibility].random_seed = 42` drives data generation and every model
  (LightGBM `deterministic=True`, single thread; NGBoost and its base learner; RSF; logistic
  regression; decision tree).
* **Traceability:** each response reports `engine_version`, `config_version` and
  `config_fingerprint`; each artifact stores a training signature (data SHA-256, config
  fingerprint, seed, feature columns); `results/training_report.json` records split sizes and date
  ranges, cleaning counts, library versions and timings.
* **Temporal evaluation:** 60/15/25 chronological split; the calibration split is used only by M4.
* **Pinned dependencies** in `requirements.txt`.
* **Fallbacks are always reported** (`model_requested`, `model_used`, `fallback_used`,
  `fallback_reason`) so every result can be attributed to the model that produced it.
* Research concept ↔ code mapping: [`docs/research_mapping.md`](docs/research_mapping.md). The
  discrete-event simulation is a separate phase; it can call `RecommendationService` directly.
