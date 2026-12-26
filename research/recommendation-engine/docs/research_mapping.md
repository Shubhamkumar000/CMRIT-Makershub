# Research mapping

Maps each concept in the research design to the code that implements it, so the implementation
and the paper can be kept aligned. Paths are relative to `src/recommendation_engine/` unless noted.

## Core pipeline

| Research concept | Implementation | Notes |
|---|---|---|
| Fault ticket, booking, facility | `schemas/ticket.py`, `schemas/booking.py`, `schemas/facility.py` | Pydantic contracts; request in `schemas/recommendation.py` |
| Features available at fault time | `features/feature_builder.py` | Same code for training and live requests (no train/serve skew); no post-creation information |
| Repair-time distribution | `prediction/` | Every model returns a `RepairTimeDistribution` (`prediction/base.py`) |
| Quantile → continuous distribution | `prediction/distribution.py` · `InterpolatedQuantileDistribution` | Rearrangement, log-linear interior, log-normal tails |
| Readiness probability `p = P(T ≤ L)` | `prediction/distribution.py` · `readiness_probability` | Conditional form `P(T ≤ e+L │ T > e)` once the ticket has been open `e` h |
| Unified predictor / model independence | `prediction/predictor.py` · `RepairTimePredictor` | Decision layer receives only `RepairTimePrediction` (plain data) |
| Controlled model fallback | `prediction/predictor.py`, `prediction/factory.py` | Reported via `model_requested`, `model_used`, `fallback_used`, `fallback_reason` |
| Candidate rooms (hard constraints) | `rooms/candidate_finder.py` · `HardConstraintCandidateFinder` | Active, not affected room, free for the whole window, capacity, equipment |
| Cost model (C_fail, C_reschedule, C_relocate, C_emergency, C_fallback) | `decision/cost_model.py` | Pure functions; weights from `config/engine.toml` (see `docs/cost_model.md`) |
| Expected cost of each action | `decision/action_scorer.py` · `ActionScorer` | REPAIR, RELOCATE (per room), RESCHEDULE, PROCEED_DEGRADED (rule-gated) |
| Action selection / ranking | `decision/decision_engine.py` · `ExpectedCostDecisionEngine`, `decision/base.py` · `rank_actions` | Lowest expected cost; deterministic ties |
| Break-even readiness `p*` | `decision/cost_model.py` · `break_even_probability` | `p* = 1 − C_alt / C_fallback` |
| Re-evaluation | `decision/reevaluation.py` (change summary), `service/recommendation_service.py` · `reevaluate` | Stateless; caller supplies current state and time |
| Explanation | `explanation/explanation_generator.py` | Deterministic templates from computed values; no LLM |
| Human oversight | API response (`requires_human_approval: true`), `schemas/feedback.py`, `service/feedback_store.py` | Engine never executes; feedback optional (JSONL) |
| Orchestration | `service/recommendation_service.py` | Single entry point for API, CLI and a future simulation |
| API | `api/` (repository root) | `docs/integration.md` |

## Models (research IDs)

| ID | Research role | Implementation | In default decision path? |
|---|---|---|---|
| M1 | Per-category quantile baseline | `prediction/baseline.py` · `PerCategoryBaseline` | Yes — final fallback |
| M2 | Shallow, interpretable decision tree | `prediction/decision_tree.py` · `DecisionTreeModel` (rules → `results/decision_tree_rules.txt`) | No — comparison |
| M3 | LightGBM quantile regression (primary) | `prediction/lightgbm_quantile.py` · `LightGBMQuantileModel` | Yes — primary |
| M4 | Conformal calibration (MAPIE) | `prediction/conformal.py` · `MapieConformalCalibrator` (split CQR on the calibration split) | Yes — applied to M3 when available (`calibrated: true`) |
| M5 | NGBoost probabilistic model | `prediction/ngboost_model.py` · `NGBoostModel` (log-normal, exact CDF) | Yes — second in fallback chain |
| M6 | Random Survival Forest (censoring) | `prediction/survival_model.py` · `RandomSurvivalForestModel` | No — experimental, explicit selection only |
| M7 | TF-IDF + logistic regression category classifier | `prediction/category_classifier.py` · `CategoryClassifier` | Only fills a missing category (≥ confidence threshold); never decides |

## Experimental protocol

| Research element | Implementation |
|---|---|
| Temporal split 60 / 15 / 25 (train / calibration / test) | `data/loader.py` · `temporal_split`; fractions in `[split]` |
| Training pipeline | `training.py` · `train_all`, `scripts/train_models.py` |
| Evaluation | `evaluation/metrics.py`, `evaluation/evaluate.py`, `scripts/evaluate_models.py` |
| Pinball loss, MAE (median), interval coverage & width | `evaluation/metrics.py` |
| Brier score of readiness (censoring-aware) | `evaluation/metrics.py` · `readiness_outcomes`, `brier_score` |
| CRPS | Closed form for NGBoost; numerical integration for quantile/tree models; NOT AVAILABLE for RSF (censored tail) |
| C-index | `evaluation/metrics.py` · `concordance_index` (Harrell, via scikit-survival) |
| Classifier accuracy / macro-F1 | `evaluation/evaluate.py` · `evaluate_classifier` |
| Synthetic data generating process | `data/synthetic.py`, `scripts/generate_sample_data.py`, `data/sample/README.md` |
| Reproducibility (seed, fingerprints) | `[reproducibility].random_seed`; `config_fingerprint`; data SHA-256 and training signatures in artifacts and `results/training_report.json` |

## Paper experiments (`src/recommendation_engine/research/`, `scripts/run_paper_experiments.py`)

| Paper element | Implementation | Output |
|---|---|---|
| D1 loader (UCI incident log → one creation-time record per incident) | `research/datasets.py` · `load_d1` | — |
| D2 loader (FMUCD UPM work orders, universities with clock-time stamps) | `research/datasets.py` · `load_d2` | — |
| Chronological 60/15/25 split (per campus for D2), rare-level pooling on training counts | `research/benchmark.py` · `chronological_split`, `datasets.group_rare_levels` | — |
| Stage-1 benchmark M1–M6, bootstrap CIs, Brier skill score, paired differences | `research/benchmark.py` · `run_stage1` | `results/paper/stage1_D{1,2}.json` |
| Censoring experiment (administrative censoring at the training cut-off) | `research/censoring.py` | `results/paper/censoring_D{1,2}.json` |
| M7 on real work-order text | `research/text_classifier.py` | `results/paper/classifier_D2.json` |
| Policy simulation P1–P7, scenario grid, paired contrasts, Holm | `research/simulation.py` | `results/paper/simulation.json` |
| Bootstrap, paired t, Holm | `research/stats.py` | — |
| Paper tables, figures and every number in the prose | `scripts/make_paper_artifacts.py` | `paper/generated/*.tex`, `paper/figures/*.pdf` |
| Revised manuscript | `paper/main.tex` | — |

Reproduce everything:

```bash
python scripts/run_paper_experiments.py stage1 --dataset d1 --path <incident_event_log.csv>
python scripts/run_paper_experiments.py stage1 --dataset d2 --path <FMUCD.csv>
python scripts/run_paper_experiments.py censoring --dataset d1 --path <incident_event_log.csv>
python scripts/run_paper_experiments.py censoring --dataset d2 --path <FMUCD.csv>
python scripts/run_paper_experiments.py classifier --path <FMUCD.csv>
python scripts/run_paper_experiments.py simulation     # needs the two stage1 runs first
python scripts/make_paper_artifacts.py
```

## Not implemented in this phase (by design)

| Research element | Status |
|---|---|
| Calibration of cost weights against real outcomes | Requires real operational data; feedback log (`results/feedback.jsonl`) is the intended input |
| Validation of M6 on live censored data | Not possible with synthetic data; M6 is marked experimental |
