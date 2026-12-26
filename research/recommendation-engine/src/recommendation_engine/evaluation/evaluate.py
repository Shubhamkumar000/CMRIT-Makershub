"""Evaluate saved model artifacts on the TEST split of the temporal split.

Used by both ``scripts/train_models.py`` (right after training) and
``scripts/evaluate_models.py`` (re-evaluating existing artifacts), so the numbers are produced by
one code path. Outputs (under ``results/``):

* ``metrics.json``            every metric, with NOT AVAILABLE + reason where it cannot be computed
* ``metrics.md``              the headline table
* ``decision_tree_rules.txt`` the interpretable M2 model
* ``plots/*.png``             reliability diagram and interval coverage
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from recommendation_engine import __version__
from recommendation_engine.config import EngineConfig
from recommendation_engine.data.loader import load_historical_tickets, temporal_split
from recommendation_engine.evaluation import metrics as m
from recommendation_engine.features.feature_builder import build_feature_frame
from recommendation_engine.prediction.base import (
    DistributionCalibrator,
    ModelUnavailableError,
    RepairTimeDistribution,
    RepairTimeModel,
)
from recommendation_engine.prediction.baseline import PerCategoryBaseline
from recommendation_engine.prediction.category_classifier import CategoryClassifier
from recommendation_engine.prediction.conformal import MapieConformalCalibrator, symmetric_pairs
from recommendation_engine.prediction.decision_tree import DecisionTreeModel
from recommendation_engine.prediction.distribution import (
    LogNormalDistribution,
    SurvivalStepDistribution,
    numerical_crps,
)
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.ngboost_model import NGBoostModel
from recommendation_engine.prediction.preprocessing import file_sha256
from recommendation_engine.prediction.survival_model import RandomSurvivalForestModel
from recommendation_engine.schemas.features import UNKNOWN_CATEGORY
from recommendation_engine.schemas.prediction import quantile_key
from recommendation_engine.utils.logging import get_logger, log_event

logger = get_logger(__name__)

REPAIR_MODEL_CLASSES: tuple[type[RepairTimeModel], ...] = (
    PerCategoryBaseline,
    DecisionTreeModel,
    LightGBMQuantileModel,
    NGBoostModel,
    RandomSurvivalForestModel,
)
CALIBRATED_NAME = "lightgbm_quantile+mapie_conformal"
# CRPS requires F(t) -> 1; a survival curve that stops short of this is a censored tail.
_CRPS_MIN_IDENTIFIED_LEVEL = 0.999


@dataclass(frozen=True)
class TestData:
    X: pd.DataFrame
    durations: np.ndarray
    observed: np.ndarray
    frame: pd.DataFrame


def load_test_data(config: EngineConfig) -> tuple[TestData, dict[str, Any]]:
    df, report = load_historical_tickets(config.training_data_file)
    split = temporal_split(df, config.split)
    test = split.test
    data = TestData(
        X=build_feature_frame(test, config.features.columns + ["description"]),
        durations=test["repair_hours"].to_numpy(dtype=float),
        observed=test["observed"].to_numpy(dtype=int),
        frame=test,
    )
    info = {
        "file": config.paths.training_data_file.as_posix(),
        "sha256": file_sha256(config.training_data_file),
        "data_source": sorted(set(df.get("data_source", pd.Series(["UNSPECIFIED"])).astype(str))),
        "cleaning": {
            "rows_in": report.rows_in,
            "rows_out": report.rows_out,
            "dropped": report.dropped,
        },
        "split": split.summary(),
    }
    return data, info


# =========================================================================== repair-time models


def evaluate_distributions(
    dists: list[RepairTimeDistribution],
    data: TestData,
    config: EngineConfig,
    *,
    risk_scores: np.ndarray | None = None,
) -> dict[str, Any]:
    levels = config.prediction.quantile_levels
    obs = data.observed == 1
    y = data.durations[obs]
    q = np.array([[d.quantile(t) for t in levels] for d, o in zip(dists, obs, strict=True) if o])
    q = np.maximum.accumulate(q, axis=1)
    col = {t: i for i, t in enumerate(levels)}

    result: dict[str, Any] = {
        "n_test": int(len(dists)),
        "n_observed": int(obs.sum()),
        "n_censored_excluded_from_quantile_metrics": int((~obs).sum()),
    }
    result["pinball_loss"] = {quantile_key(t): m.pinball_loss(y, q[:, col[t]], t) for t in levels}
    result["pinball_loss_mean"] = float(np.mean(list(result["pinball_loss"].values())))
    result["mae_median_hours"] = m.mean_absolute_error(y, q[:, col[0.5]])

    intervals = {}
    for lower, upper, confidence in symmetric_pairs(levels):
        lo, hi = q[:, col[lower]], q[:, col[upper]]
        intervals[f"{confidence:.0%}"] = {
            "nominal": confidence,
            "coverage": m.interval_coverage(y, lo, hi),
            "mean_width_hours": m.interval_width(lo, hi),
        }
    result["intervals"] = intervals

    brier, reliability = {}, {}
    for h in config.evaluation.readiness_horizons_hours:
        outcome, known = m.readiness_outcomes(data.durations, data.observed, h)
        p = np.array([d.cdf(h) for d in dists])
        brier[f"{h:g}h"] = {"brier": m.brier_score(p[known], outcome[known]), "n": int(known.sum())}
        reliability[f"{h:g}h"] = m.reliability_curve(p[known], outcome[known])
    result["readiness_brier"] = brier
    result["reliability"] = reliability

    result["crps_mean_hours"], result["crps_method"] = _crps(dists, data)

    risk = risk_scores if risk_scores is not None else -np.array([d.quantile(0.5) for d in dists])
    result["c_index"] = m.concordance_index(data.durations, data.observed, risk)
    result["c_index_risk_score"] = "model risk score" if risk_scores is not None else "-median"
    return result


def _crps(dists: list[RepairTimeDistribution], data: TestData) -> tuple[float | str, str]:
    obs = data.observed == 1
    chosen = [d for d, o in zip(dists, obs, strict=True) if o]
    y = data.durations[obs]
    if any(
        isinstance(d, SurvivalStepDistribution)
        and d.max_identified_level < _CRPS_MIN_IDENTIFIED_LEVEL
        for d in chosen
    ):
        return m.NOT_AVAILABLE, "survival curve does not reach 1 (censored tail)"
    if all(isinstance(d, LogNormalDistribution) for d in chosen):
        values = [d.crps(float(t)) for d, t in zip(chosen, y, strict=True)]  # type: ignore[attr-defined]
        return float(np.mean(values)), "closed form (log-normal)"
    values = [numerical_crps(d, float(t)) for d, t in zip(chosen, y, strict=True)]
    return float(np.mean(values)), "numerical integration of the predictive CDF"


def evaluate_repair_model(
    model: RepairTimeModel,
    data: TestData,
    config: EngineConfig,
    calibrator: DistributionCalibrator | None = None,
) -> dict[str, Any]:
    dists = model.predict_frame(data.X)
    if calibrator is not None:
        dists = [calibrator.calibrate(d, None) for d in dists]  # type: ignore[arg-type]
    risk = model.risk_scores(data.X) if isinstance(model, RandomSurvivalForestModel) else None
    result = evaluate_distributions(dists, data, config, risk_scores=risk)
    result["status"] = "EVALUATED"
    return result


# =========================================================================== classifier


def evaluate_classifier(
    classifier: CategoryClassifier, data: TestData, config: EngineConfig
) -> dict[str, Any]:
    frame = data.frame
    known = (frame["category"] != UNKNOWN_CATEGORY) & (frame["description"].str.strip() != "")
    texts = frame.loc[known, "description"].tolist()
    truth = frame.loc[known, "category"].tolist()
    predicted, confidence = classifier.predict_many(texts)
    result: dict[str, Any] = {"status": "EVALUATED", "n_test": len(truth)}
    result.update(m.classification_metrics(truth, predicted))
    threshold = config.classifier.min_confidence
    confident = confidence >= threshold
    result["min_confidence"] = threshold
    result["share_above_threshold"] = float(confident.mean())
    if confident.any():
        result["accuracy_above_threshold"] = float(
            np.mean(np.array(predicted)[confident] == np.array(truth)[confident])
        )
    else:
        result["accuracy_above_threshold"] = m.NOT_AVAILABLE
    return result


# =========================================================================== orchestration


def evaluate_saved_models(
    config: EngineConfig,
    models_dir: Path | None = None,
    results_dir: Path | None = None,
    *,
    make_plots: bool = True,
) -> dict[str, Any]:
    models_dir = models_dir or config.models_dir
    results_dir = results_dir or config.results_dir
    results_dir.mkdir(parents=True, exist_ok=True)
    data, data_info = load_test_data(config)

    repair: dict[str, Any] = {}
    loaded: dict[str, RepairTimeModel] = {}
    for cls in REPAIR_MODEL_CLASSES:
        try:
            model = cls.load(models_dir)
        except ModelUnavailableError as exc:
            repair[cls.name] = {"status": m.NOT_AVAILABLE, "reason": exc.reason}
            continue
        loaded[cls.name] = model
        repair[cls.name] = evaluate_repair_model(model, data, config)
        log_event(logger, "model_evaluated", model=cls.name)

    try:
        calibrator = MapieConformalCalibrator.load(models_dir)
        base = loaded.get(LightGBMQuantileModel.name)
        if base is None:
            raise ModelUnavailableError(calibrator.name, "LightGBM artifact unavailable")
        if calibrator.base_signature != getattr(base, "signature", None):
            raise ModelUnavailableError(calibrator.name, "fitted for a different LightGBM artifact")
        repair[CALIBRATED_NAME] = evaluate_repair_model(base, data, config, calibrator)
        repair[CALIBRATED_NAME]["calibration_metadata"] = calibrator.metadata
    except ModelUnavailableError as exc:
        repair[CALIBRATED_NAME] = {"status": m.NOT_AVAILABLE, "reason": exc.reason}

    try:
        classifier_result = evaluate_classifier(CategoryClassifier.load(models_dir), data, config)
    except ModelUnavailableError as exc:
        classifier_result = {"status": m.NOT_AVAILABLE, "reason": exc.reason}

    report = {
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "engine_version": __version__,
        "config_fingerprint": config.fingerprint(),
        "random_seed": config.reproducibility.random_seed,
        "data": data_info,
        "notes": [
            "Evaluated on the TEST split (newest 25% by created_at); no random splitting.",
            "Quantile metrics use resolved tickets only; censored tickets are counted, not scored.",
            "Brier scores use tickets whose within-horizon outcome is known (see metrics.py).",
            "Readiness here is P(T <= h) at ticket creation (no elapsed-time conditioning).",
            "Data are SYNTHETIC: these numbers validate the pipeline, not real-world accuracy.",
        ],
        "repair_time_models": repair,
        "category_classifier": classifier_result,
    }
    (results_dir / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    (results_dir / "metrics.md").write_text(render_markdown(report, config))
    if DecisionTreeModel.name in loaded:
        tree = loaded[DecisionTreeModel.name]
        (results_dir / "decision_tree_rules.txt").write_text(tree.rules() + "\n")  # type: ignore[attr-defined]
    if make_plots:
        from recommendation_engine.evaluation.plots import write_plots

        report["plots"] = write_plots(report, results_dir / "plots", config)
        (results_dir / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def _fmt(value: Any, digits: int = 3) -> str:
    if isinstance(value, int | float) and not isinstance(value, bool):
        return f"{value:.{digits}f}"
    return str(value)


def render_markdown(report: dict[str, Any], config: EngineConfig) -> str:
    horizons = config.evaluation.readiness_horizons_hours
    mid = f"{horizons[len(horizons) // 2]:g}h"
    lines = [
        "# Model evaluation (test split)",
        "",
        "> SYNTHETIC / DEMONSTRATION DATA. These metrics validate the pipeline; they are not "
        "evidence of real-world accuracy.",
        "",
        f"Config fingerprint `{report['config_fingerprint']}` · seed {report['random_seed']} · "
        f"data sha256 `{report['data']['sha256'][:12]}` · generated {report['generated_at']}",
        "",
        "## Repair-time models",
        "",
        f"| Model | Pinball (mean) | MAE median (h) | 80% cov. | 80% width (h) | 50% cov. | "
        f"Brier @{mid} | CRPS (h) | C-index |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for name, r in report["repair_time_models"].items():
        if r.get("status") != "EVALUATED":
            lines.append(f"| {name} | {r['status']}: {r.get('reason', '')} |  |  |  |  |  |  |  |")
            continue
        iv = r["intervals"]
        lines.append(
            "| "
            + " | ".join(
                [
                    name,
                    _fmt(r["pinball_loss_mean"]),
                    _fmt(r["mae_median_hours"], 2),
                    _fmt(iv.get("80%", {}).get("coverage", m.NOT_AVAILABLE)),
                    _fmt(iv.get("80%", {}).get("mean_width_hours", m.NOT_AVAILABLE), 2),
                    _fmt(iv.get("50%", {}).get("coverage", m.NOT_AVAILABLE)),
                    _fmt(r["readiness_brier"].get(mid, {}).get("brier", m.NOT_AVAILABLE)),
                    _fmt(r["crps_mean_hours"], 2),
                    _fmt(r["c_index"]),
                ]
            )
            + " |"
        )
    c = report["category_classifier"]
    lines += ["", "## Category classifier (M7, auxiliary)", ""]
    if c.get("status") == "EVALUATED":
        lines += [
            f"* Accuracy: {_fmt(c['accuracy'])} · Macro F1: {_fmt(c['macro_f1'])} "
            f"(n = {c['n_test']})",
            f"* Share of predictions with confidence >= {c['min_confidence']}: "
            f"{_fmt(c['share_above_threshold'])}; accuracy among them: "
            f"{_fmt(c['accuracy_above_threshold'])}",
        ]
    else:
        lines.append(f"* {c['status']}: {c.get('reason', '')}")
    lines += ["", "## Notes", "", *(f"* {n}" for n in report["notes"]), ""]
    return "\n".join(lines)
