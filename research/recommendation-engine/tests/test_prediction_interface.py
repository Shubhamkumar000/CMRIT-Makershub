"""Prediction-layer contracts: distributions, readiness probability, predictor fallback chain.

Concrete research models (M1-M7) are tested in test_prediction.py from Phase 3 onwards. Here we
use small analytic distributions whose readiness probabilities are known in closed form.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from recommendation_engine.prediction.base import (
    DistributionCalibrator,
    ModelUnavailableError,
    RepairTimeDistribution,
    RepairTimeModel,
)
from recommendation_engine.prediction.distribution import readiness_probability
from recommendation_engine.prediction.predictor import ModelRegistry, RepairTimePredictor
from recommendation_engine.schemas import FeatureVector

# ----------------------------------------------------------------------------- test doubles


class Exponential(RepairTimeDistribution):
    def __init__(self, mean_hours: float):
        self.rate = 1.0 / mean_hours

    def cdf(self, t: float) -> float:
        return 0.0 if t <= 0 else 1.0 - math.exp(-self.rate * t)

    def quantile(self, tau: float) -> float:
        return -math.log(1.0 - tau) / self.rate


class Uniform(RepairTimeDistribution):
    def __init__(self, low: float, high: float):
        self.low, self.high = low, high

    def cdf(self, t: float) -> float:
        return min(1.0, max(0.0, (t - self.low) / (self.high - self.low)))

    def quantile(self, tau: float) -> float:
        return self.low + tau * (self.high - self.low)


class _StubModel(RepairTimeModel):
    name = "stub"

    def __init__(self, dist_factory=lambda: Exponential(2.0)):
        self._dist_factory = dist_factory
        self.calls = 0

    def fit(self, X, durations_hours, observed=None):
        return self

    def predict_frame(self, X: pd.DataFrame):
        self.calls += 1
        return [self._dist_factory() for _ in range(len(X))]

    def save(self, directory: Path) -> Path:
        return directory

    @classmethod
    def load(cls, directory: Path):
        raise ModelUnavailableError(cls.name, "stub has no artifacts")


class _BrokenModel(_StubModel):
    def predict_frame(self, X):
        raise RuntimeError("boom")


class _ShiftCalibrator(DistributionCalibrator):
    """Multiplies repair times by a factor (stand-in for conformal widening)."""

    name = "shift"

    def __init__(self, factor=2.0, supported=("lightgbm_quantile",), fail=False):
        self.factor, self.supported, self.fail = factor, set(supported), fail

    def supports(self, model_name):
        return model_name in self.supported

    def calibrate(self, distribution, features):
        if self.fail:
            raise ValueError("calibration exploded")
        return Exponential(2.0 * self.factor)


FEATURES = FeatureVector(
    category="PROJECTOR", severity=3, priority=2, hour_of_day=9, day_of_week=3, is_weekend=0
)


def _registry(**loaders) -> ModelRegistry:
    reg = ModelRegistry()
    roles = {
        "lightgbm_quantile": "primary",
        "ngboost": "fallback",
        "per_category_baseline": "fallback",
    }
    for name, loader in loaders.items():
        reg.register(name, loader, role=roles.get(name, "comparison"))
    return reg


def _healthy_registry() -> ModelRegistry:
    return _registry(
        lightgbm_quantile=_StubModel, ngboost=_StubModel, per_category_baseline=_StubModel
    )


def _unavailable(name, reason="artifact missing"):
    def loader():
        raise ModelUnavailableError(name, reason)

    return loader


def _import_error():
    raise ImportError("libomp.dylib not found")


# ----------------------------------------------------------------------------- interfaces


def test_interfaces_are_abstract():
    for cls in (RepairTimeDistribution, RepairTimeModel, DistributionCalibrator):
        with pytest.raises(TypeError):
            cls()  # type: ignore[abstract]


def test_quantiles_are_forced_monotone():
    class Jittery(Uniform):
        def quantile(self, tau):  # slightly non-monotone numeric output
            return super().quantile(tau) - (0.3 if tau == 0.5 else 0.0)

    q = Jittery(0, 4).quantiles([0.25, 0.5, 0.75])
    values = list(q.values())
    assert values == sorted(values)
    assert list(q) == ["q25", "q50", "q75"]


# ----------------------------------------------------------------------------- readiness


def test_readiness_at_ticket_creation_equals_cdf():
    dist = Exponential(2.0)
    r = readiness_probability(dist, hours_until_booking=4.0, elapsed_repair_hours=0.0)
    assert r.probability == pytest.approx(1 - math.exp(-2.0))
    assert r.conditioned_on_elapsed is False


@pytest.mark.parametrize("elapsed", [0.5, 1.0, 3.0, 10.0])
def test_conditional_readiness_is_memoryless_for_exponential(elapsed):
    dist = Exponential(2.0)
    r = readiness_probability(dist, 4.0, elapsed, condition_on_elapsed=True)
    assert r.probability == pytest.approx(dist.cdf(4.0))
    assert r.conditioned_on_elapsed is True


def test_conditional_differs_from_unconditional_when_not_memoryless():
    dist = Uniform(0.0, 4.0)
    unconditional = readiness_probability(dist, 1.0, 2.0, condition_on_elapsed=False)
    conditional = readiness_probability(dist, 1.0, 2.0, condition_on_elapsed=True)
    assert unconditional.probability == pytest.approx(0.75)  # F(3)
    assert conditional.probability == pytest.approx(0.5)  # (F(3) - F(2)) / (1 - F(2))


def test_booking_already_started_gives_zero():
    assert readiness_probability(Exponential(2.0), 0.0, 1.0).probability == 0.0
    assert readiness_probability(Exponential(2.0), -1.0, 1.0).probability == 0.0


def test_degenerate_conditioning_is_conservative_and_flagged():
    r = readiness_probability(Uniform(0.0, 4.0), 2.0, 5.0, condition_on_elapsed=True)
    assert r.probability == 0.0
    assert r.degenerate is True


def test_negative_elapsed_rejected():
    with pytest.raises(ValueError):
        readiness_probability(Exponential(2.0), 1.0, -0.1)


@pytest.mark.parametrize("dist", [Exponential(0.5), Exponential(8.0), Uniform(1.0, 5.0)])
def test_readiness_is_a_probability_and_monotone_in_lead_time(dist):
    grid = np.linspace(0.01, 12, 60)
    probs = [readiness_probability(dist, float(L), 0.7).probability for L in grid]
    assert all(0.0 <= p <= 1.0 for p in probs)
    assert all(b >= a - 1e-12 for a, b in zip(probs, probs[1:], strict=False))


# ----------------------------------------------------------------------------- predictor


def test_primary_model_used_when_available(config):
    predictor = RepairTimePredictor(
        _healthy_registry(),
        config.prediction,
    )
    pred = predictor.predict(FEATURES, hours_until_booking=4.0, elapsed_repair_hours=1.0)
    assert pred.model_requested == pred.model_used == "lightgbm_quantile"
    assert pred.fallback_used is False and pred.fallback_reason is None
    assert list(pred.quantiles) == [f"q{5 * k:02d}" for k in range(1, 20)]
    assert pred.median_hours == pytest.approx(2.0 * math.log(2))
    assert pred.lower_bound_hours == pred.quantiles["q05"]
    assert pred.upper_bound_hours == pred.quantiles["q95"]
    assert pred.interval_level == pytest.approx(0.9)
    assert pred.probability_ready == pytest.approx(1 - math.exp(-2.0))
    assert pred.conditioned_on_elapsed is True


def test_fallback_is_reported_when_primary_artifact_missing(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_unavailable("lightgbm_quantile"),
            ngboost=_StubModel,
            per_category_baseline=_StubModel,
        ),
        config.prediction,
    )
    pred = predictor.predict(FEATURES, 4.0)
    assert pred.model_requested == "lightgbm_quantile"
    assert pred.model_used == "ngboost"
    assert pred.fallback_used is True
    assert "lightgbm_quantile: artifact missing" in pred.fallback_reason


def test_import_failure_falls_through_chain(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_import_error,
            ngboost=_unavailable("ngboost"),
            per_category_baseline=_StubModel,
        ),
        config.prediction,
    )
    pred = predictor.predict(FEATURES, 4.0)
    assert pred.model_used == "per_category_baseline"
    assert "ImportError" in pred.fallback_reason and "ngboost" in pred.fallback_reason


def test_prediction_time_failure_falls_back(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_BrokenModel, ngboost=_StubModel, per_category_baseline=_StubModel
        ),
        config.prediction,
    )
    pred = predictor.predict(FEATURES, 4.0)
    assert pred.model_used == "ngboost"
    assert "prediction failed (RuntimeError)" in pred.fallback_reason


def test_all_models_unavailable_raises(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_unavailable("lightgbm_quantile"),
            ngboost=_unavailable("ngboost"),
            per_category_baseline=_unavailable("per_category_baseline", "no data"),
        ),
        config.prediction,
    )
    with pytest.raises(ModelUnavailableError, match="no data"):
        predictor.predict(FEATURES, 4.0)


def test_explicit_model_request_and_unknown_model(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_StubModel,
            ngboost=_StubModel,
            per_category_baseline=_StubModel,
            decision_tree=_StubModel,
        ),
        config.prediction,
    )
    pred = predictor.predict(FEATURES, 4.0, model_name="decision_tree")
    assert pred.model_used == "decision_tree"
    with pytest.raises(ValueError, match="unknown model"):
        predictor.predict(FEATURES, 4.0, model_name="not_a_model")


def test_models_are_loaded_once():
    calls = {"n": 0}

    def loader():
        calls["n"] += 1
        return _StubModel()

    reg = _registry(lightgbm_quantile=loader)
    reg.get("lightgbm_quantile")
    reg.get("lightgbm_quantile")
    assert calls["n"] == 1
    reg.reset()
    reg.get("lightgbm_quantile")
    assert calls["n"] == 2


def test_duplicate_registration_rejected():
    reg = _registry(lightgbm_quantile=_StubModel)
    with pytest.raises(ValueError):
        reg.register("lightgbm_quantile", _StubModel, role="primary")


def test_calibration_applied_and_reported(config):
    predictor = RepairTimePredictor(
        _healthy_registry(),
        config.prediction,
        calibrator_loader=_ShiftCalibrator,
    )
    pred = predictor.predict(FEATURES, 4.0)
    assert pred.calibrated is True
    assert pred.median_hours == pytest.approx(4.0 * math.log(2))


def test_calibration_not_applied_to_unsupported_model(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_unavailable("lightgbm_quantile"),
            ngboost=_StubModel,
            per_category_baseline=_StubModel,
        ),
        config.prediction,
        calibrator_loader=_ShiftCalibrator,
    )
    pred = predictor.predict(FEATURES, 4.0)
    assert (pred.model_used, pred.calibrated) == ("ngboost", False)


def test_calibration_failure_degrades_gracefully(config):
    predictor = RepairTimePredictor(
        _healthy_registry(),
        config.prediction,
        calibrator_loader=lambda: _ShiftCalibrator(fail=True),
    )
    pred = predictor.predict(FEATURES, 4.0)
    assert pred.calibrated is False
    assert any("Calibration skipped" in w for w in pred.warnings)


def test_missing_calibrator_artifact_is_not_an_error(config):
    def loader():
        raise FileNotFoundError("mapie artifact")

    predictor = RepairTimePredictor(
        _healthy_registry(),
        config.prediction,
        calibrator_loader=loader,
    )
    assert predictor.predict(FEATURES, 4.0).calibrated is False


def test_calibration_disabled_in_config(config):
    cfg = config.prediction.model_copy(update={"use_calibration": False})
    predictor = RepairTimePredictor(
        _healthy_registry(),
        cfg,
        calibrator_loader=_ShiftCalibrator,
    )
    assert predictor.predict(FEATURES, 4.0).calibrated is False


def test_degenerate_readiness_adds_warning(config):
    model = lambda: _StubModel(lambda: Uniform(0.0, 2.0))  # noqa: E731
    predictor = RepairTimePredictor(
        _registry(lightgbm_quantile=model, ngboost=model, per_category_baseline=model),
        config.prediction,
    )
    pred = predictor.predict(FEATURES, 2.0, elapsed_repair_hours=3.0)
    assert pred.probability_ready == 0.0
    assert any("longer than the model's predicted" in w for w in pred.warnings)


def test_model_status_reports_availability(config):
    predictor = RepairTimePredictor(
        _registry(
            lightgbm_quantile=_import_error,
            ngboost=_StubModel,
            per_category_baseline=_StubModel,
            decision_tree=_StubModel,
        ),
        config.prediction,
    )
    statuses = {s.name: s for s in predictor.model_statuses()}
    assert statuses["lightgbm_quantile"].available is False
    assert "ImportError" in statuses["lightgbm_quantile"].reason
    assert statuses["ngboost"].available is True
    assert statuses["decision_tree"].in_fallback_chain is False


def test_predictions_are_deterministic(config):
    predictor = RepairTimePredictor(
        _healthy_registry(),
        config.prediction,
    )
    assert predictor.predict(FEATURES, 4.0, 1.0) == predictor.predict(FEATURES, 4.0, 1.0)
