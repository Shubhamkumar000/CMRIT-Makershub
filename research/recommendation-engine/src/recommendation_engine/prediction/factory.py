"""Wires the concrete repair-time models into the registry used by the service.

Registered models (the configured ``fallback_chain`` decides which are tried by default):

=========================  ============  =============================================
per_category_baseline      fallback      M1, always available (fits from data if needed)
decision_tree              comparison    M2
lightgbm_quantile          primary       M3 (+ M4 conformal calibration when present)
ngboost                    fallback      M5
random_survival_forest     experimental  M6, explicit selection only
=========================  ============  =============================================

A model whose artifact is missing or whose library cannot be imported is reported as unavailable
with the reason and skipped; it is never silently replaced.
"""

from __future__ import annotations

from recommendation_engine.config import EngineConfig
from recommendation_engine.data.loader import load_historical_tickets, temporal_split
from recommendation_engine.features.feature_builder import build_feature_frame
from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.baseline import PerCategoryBaseline
from recommendation_engine.prediction.conformal import MapieConformalCalibrator
from recommendation_engine.prediction.decision_tree import DecisionTreeModel
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.ngboost_model import NGBoostModel
from recommendation_engine.prediction.predictor import ModelRegistry, RepairTimePredictor
from recommendation_engine.prediction.survival_model import RandomSurvivalForestModel
from recommendation_engine.utils.logging import get_logger, log_event

logger = get_logger(__name__)


def fit_baseline_from_training_data(config: EngineConfig) -> PerCategoryBaseline:
    """Fit M1 on the TRAINING portion of the temporal split of the configured data file.

    Using the same split as ``scripts/train_models.py`` means predictions are identical whether
    or not a saved artifact exists.
    """
    path = config.training_data_file
    try:
        df, _ = load_historical_tickets(path)
    except FileNotFoundError as exc:
        raise ModelUnavailableError(
            PerCategoryBaseline.name, f"no training data ({path.name})"
        ) from exc
    train = temporal_split(df, config.split).train
    features = build_feature_frame(train, ["category"])
    model = PerCategoryBaseline(
        config.prediction.quantile_levels, config.models.baseline.min_category_samples
    )
    model.fit(features, train["repair_hours"].to_numpy(), train["observed"].to_numpy())
    model.metadata = {
        "source": str(path.relative_to(config.project_root))
        if path.is_relative_to(config.project_root)
        else path.name,
        "split": "train",
        "train_from": train["created_at"].min().isoformat(),
        "train_to": train["created_at"].max().isoformat(),
    }
    return model


def load_or_fit_baseline(config: EngineConfig) -> PerCategoryBaseline:
    try:
        return PerCategoryBaseline.load(config.models_dir)
    except ModelUnavailableError as exc:
        log_event(logger, "baseline_fit_at_startup", reason=exc.reason)
        return fit_baseline_from_training_data(config)


def build_registry(config: EngineConfig) -> ModelRegistry:
    models_dir = config.models_dir
    registry = ModelRegistry()
    registry.register(
        PerCategoryBaseline.name,
        lambda: load_or_fit_baseline(config),
        role="fallback",
        description=PerCategoryBaseline.description,
    )
    registry.register(
        DecisionTreeModel.name,
        lambda: DecisionTreeModel.load(models_dir),
        role="comparison",
        description=DecisionTreeModel.description,
    )
    registry.register(
        LightGBMQuantileModel.name,
        lambda: LightGBMQuantileModel.load(models_dir),
        role="primary",
        description=LightGBMQuantileModel.description,
    )
    registry.register(
        NGBoostModel.name,
        lambda: NGBoostModel.load(models_dir),
        role="fallback",
        description=NGBoostModel.description,
    )
    registry.register(
        RandomSurvivalForestModel.name,
        lambda: RandomSurvivalForestModel.load(models_dir),
        role="experimental",
        description=RandomSurvivalForestModel.description,
    )
    return registry


def make_calibrator_loader(config: EngineConfig, registry: ModelRegistry):
    """Load M4 and refuse it if it was fitted for a different LightGBM artifact."""

    def loader() -> MapieConformalCalibrator:
        calibrator = MapieConformalCalibrator.load(config.models_dir)
        try:
            base = registry.get(LightGBMQuantileModel.name)
        except ModelUnavailableError:
            return calibrator  # irrelevant: it only applies to LightGBM predictions
        signature = getattr(base, "signature", None)
        if calibrator.base_signature != signature:
            raise ModelUnavailableError(
                MapieConformalCalibrator.name,
                "calibrator was fitted for a different LightGBM artifact; retrain",
            )
        return calibrator

    return loader


def build_predictor(config: EngineConfig) -> RepairTimePredictor:
    registry = build_registry(config)
    return RepairTimePredictor(
        registry, config.prediction, calibrator_loader=make_calibrator_loader(config, registry)
    )
