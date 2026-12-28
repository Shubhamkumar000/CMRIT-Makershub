"""Training pipeline for every model (spec section 23).

1. Load training data.  2. Validate columns.  3. Clean.  4. Build features (same code as live
requests).  5. Temporal split: oldest 60 % train, next 15 % calibration, newest 25 % test.
6. Train M1, M2, M3, M5, M6, M7 on TRAIN; fit M4 (conformal) on CALIBRATION.  7. Save artifacts to
``models/``.  8-9. Evaluate on TEST and write metrics to ``results/``.

A model whose library is unavailable is SKIPPED with the reason (the rest still train); nothing is
silently substituted. All randomness uses ``[reproducibility].random_seed``.
"""

from __future__ import annotations

import json
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from recommendation_engine import __version__
from recommendation_engine.config import EngineConfig
from recommendation_engine.data.loader import load_historical_tickets, temporal_split
from recommendation_engine.evaluation.evaluate import evaluate_saved_models
from recommendation_engine.features.feature_builder import build_feature_frame
from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.baseline import PerCategoryBaseline
from recommendation_engine.prediction.category_classifier import CategoryClassifier
from recommendation_engine.prediction.conformal import MapieConformalCalibrator
from recommendation_engine.prediction.decision_tree import DecisionTreeModel
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.ml_base import ArtifactModel
from recommendation_engine.prediction.ngboost_model import NGBoostModel
from recommendation_engine.prediction.preprocessing import (
    file_sha256,
    library_versions,
    training_signature,
)
from recommendation_engine.prediction.survival_model import RandomSurvivalForestModel
from recommendation_engine.utils.logging import get_logger, log_event

logger = get_logger(__name__)

ML_MODELS: tuple[type[ArtifactModel], ...] = (
    DecisionTreeModel,
    LightGBMQuantileModel,
    NGBoostModel,
    RandomSurvivalForestModel,
)


def train_all(
    config: EngineConfig,
    *,
    models_dir: Path | None = None,
    results_dir: Path | None = None,
    make_plots: bool = True,
) -> dict[str, Any]:
    models_dir = models_dir or config.models_dir
    results_dir = results_dir or config.results_dir
    models_dir.mkdir(parents=True, exist_ok=True)
    results_dir.mkdir(parents=True, exist_ok=True)
    started = time.perf_counter()

    # 1-3: load, validate, clean
    df, cleaning = load_historical_tickets(config.training_data_file)
    data_hash = file_sha256(config.training_data_file)
    # 5: temporal split
    split = temporal_split(df, config.split)
    # 4: features (identical code path to live requests)
    columns = config.features.columns
    X_train = build_feature_frame(split.train, columns)
    X_cal = build_feature_frame(split.calibration, columns)
    y_train = split.train["repair_hours"].to_numpy(dtype=float)
    o_train = split.train["observed"].to_numpy(dtype=int)

    def signature(name: str) -> str:
        return training_signature(
            model=name,
            data_sha256=data_hash,
            config=config.fingerprint(),
            seed=config.reproducibility.random_seed,
            columns=columns,
            engine_version=__version__,
        )

    common_metadata = {
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "data_sha256": data_hash,
        "config_fingerprint": config.fingerprint(),
        "train_rows": len(split.train),
        "train_from": split.train["created_at"].min().isoformat(),
        "train_to": split.train["created_at"].max().isoformat(),
    }
    statuses: dict[str, str] = {}
    durations: dict[str, float] = {}

    # 6-7: train and save
    t0 = time.perf_counter()
    baseline = PerCategoryBaseline(
        config.prediction.quantile_levels, config.models.baseline.min_category_samples
    ).fit(X_train, y_train, o_train)
    baseline.metadata = {**common_metadata, "split": "train"}
    baseline.save(models_dir)
    statuses[baseline.name] = "TRAINED"
    durations[baseline.name] = time.perf_counter() - t0

    lightgbm: LightGBMQuantileModel | None = None
    for cls in ML_MODELS:
        t0 = time.perf_counter()
        try:
            model = cls.from_config(config).fit(X_train, y_train, o_train)
            model.signature = signature(cls.name)
            model.metadata = {**common_metadata, **model.metadata}
            model.save(models_dir)
            statuses[cls.name] = "TRAINED"
            if isinstance(model, LightGBMQuantileModel):
                lightgbm = model
        except ModelUnavailableError as exc:
            statuses[cls.name] = f"SKIPPED: {exc.reason}"
            _remove_stale(models_dir / cls.artifact_name)
        except Exception as exc:  # report and continue; other models are independent
            logger.exception("training %s failed", cls.name)
            statuses[cls.name] = f"FAILED: {type(exc).__name__}: {exc}"
            _remove_stale(models_dir / cls.artifact_name)
        durations[cls.name] = time.perf_counter() - t0
        log_event(logger, "model_trained", model=cls.name, status=statuses[cls.name])

    t0 = time.perf_counter()
    calibrator_name = MapieConformalCalibrator.name
    if lightgbm is None:
        statuses[calibrator_name] = "SKIPPED: LightGBM model not trained"
        _remove_stale(models_dir / MapieConformalCalibrator.artifact_name)
    else:
        try:
            calibrator = MapieConformalCalibrator.fit(
                lightgbm,
                X_cal,
                split.calibration["repair_hours"].to_numpy(dtype=float),
                split.calibration["observed"].to_numpy(dtype=int),
            )
            calibrator.save(models_dir)
            statuses[calibrator_name] = "TRAINED"
        except ModelUnavailableError as exc:
            statuses[calibrator_name] = f"SKIPPED: {exc.reason}"
            _remove_stale(models_dir / MapieConformalCalibrator.artifact_name)
    durations[calibrator_name] = time.perf_counter() - t0

    t0 = time.perf_counter()
    classifier = CategoryClassifier.from_config(config).fit(
        split.train["description"].tolist(), split.train["category"].tolist()
    )
    classifier.metadata = {**common_metadata, **classifier.metadata}
    classifier.save(models_dir)
    statuses[classifier.name] = "TRAINED"
    durations[classifier.name] = time.perf_counter() - t0

    # 8-9: evaluate and save metrics
    evaluation = evaluate_saved_models(config, models_dir, results_dir, make_plots=make_plots)
    report = {
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "engine_version": __version__,
        "config_fingerprint": config.fingerprint(),
        "random_seed": config.reproducibility.random_seed,
        "data": {
            "file": config.paths.training_data_file.as_posix(),
            "sha256": data_hash,
            "cleaning": {
                "rows_in": cleaning.rows_in,
                "rows_out": cleaning.rows_out,
                "dropped": cleaning.dropped,
            },
            "split": split.summary(),
        },
        "models": statuses,
        "training_seconds": {k: round(v, 2) for k, v in durations.items()},
        "total_seconds": round(time.perf_counter() - started, 2),
        "library_versions": library_versions("lightgbm", "ngboost", "sksurv", "mapie"),
        "artifacts_dir": str(models_dir),
        "results_dir": str(results_dir),
    }
    (results_dir / "training_report.json").write_text(json.dumps(report, indent=2) + "\n")
    report["evaluation"] = evaluation
    return report


def _remove_stale(path: Path) -> None:
    """Never leave an artifact from an older run next to freshly trained ones."""
    if path.exists():
        path.unlink()
