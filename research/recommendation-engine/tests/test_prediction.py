"""Concrete prediction components: quantile->CDF interpolation and the M1 baseline.

ML models (M2-M7) are added to this file in Phase 4.
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd
import pytest

from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.baseline import ARTIFACT_NAME, PerCategoryBaseline
from recommendation_engine.prediction.distribution import (
    InterpolatedQuantileDistribution,
    readiness_probability,
)
from recommendation_engine.prediction.factory import (
    build_predictor,
    fit_baseline_from_training_data,
    load_or_fit_baseline,
)
from recommendation_engine.schemas import FeatureVector

LEVELS = [0.10, 0.25, 0.50, 0.75, 0.90]
SPEC_QUANTILES = [0.8, 1.1, 1.8, 2.7, 4.1]  # the example from the specification


# ----------------------------------------------------------------------------- interpolation


@pytest.fixture
def dist() -> InterpolatedQuantileDistribution:
    return InterpolatedQuantileDistribution(LEVELS, SPEC_QUANTILES)


def test_cdf_hits_every_knot(dist):
    for tau, q in zip(LEVELS, SPEC_QUANTILES, strict=True):
        assert dist.cdf(q) == pytest.approx(tau)
        assert dist.quantile(tau) == pytest.approx(q)


@pytest.mark.parametrize("tau", [0.001, 0.03, 0.1, 0.2, 0.5, 0.6, 0.9, 0.97, 0.999])
def test_quantile_is_inverse_of_cdf(dist, tau):
    assert dist.cdf(dist.quantile(tau)) == pytest.approx(tau, abs=1e-9)


def test_interior_is_log_linear(dist):
    # halfway between q50=1.8 and q75=2.7 on the log scale -> tau halfway between 0.5 and 0.75
    t = float(np.exp((np.log(1.8) + np.log(2.7)) / 2))
    assert dist.cdf(t) == pytest.approx(0.625)


def test_cdf_monotone_bounded_and_zero_for_nonpositive(dist):
    grid = np.concatenate([[-1.0, 0.0], np.geomspace(1e-3, 1e3, 400)])
    values = [dist.cdf(float(t)) for t in grid]
    assert values[0] == values[1] == 0.0
    assert all(0.0 <= v <= 1.0 for v in values)
    assert all(b >= a for a, b in zip(values, values[1:], strict=False))
    # tails stay strictly inside (0, 1) at practically relevant distances
    assert 0.0 < dist.cdf(0.1) < 0.1 and 0.9 < dist.cdf(24.0) < 1.0


def test_tails_are_continuous_at_the_edges(dist):
    for q, tau in ((0.8, 0.10), (4.1, 0.90)):
        assert dist.cdf(q * (1 - 1e-9)) == pytest.approx(tau, abs=1e-6)
        assert dist.cdf(q * (1 + 1e-9)) == pytest.approx(tau, abs=1e-6)


def test_crossing_quantiles_are_rearranged():
    d = InterpolatedQuantileDistribution(LEVELS, [0.8, 1.9, 1.8, 2.7, 4.1])
    assert list(d.values) == sorted(d.values)
    assert d.cdf(1.85) <= d.cdf(1.9)


def test_tied_quantiles_are_handled():
    d = InterpolatedQuantileDistribution(LEVELS, [1.0, 1.0, 2.0, 3.0, 5.0])
    assert d.cdf(1.0) == pytest.approx(0.25)  # right-continuous at the tie
    assert d.cdf(0.999) < 0.101


def test_all_equal_quantiles_behave_like_a_point_mass():
    d = InterpolatedQuantileDistribution(LEVELS, [2.0] * 5)
    assert d.cdf(1.9) < 1e-6 and d.cdf(2.1) > 1 - 1e-6


def test_invalid_inputs_rejected():
    with pytest.raises(ValueError):
        InterpolatedQuantileDistribution([0.5, 0.1], [1, 2])
    with pytest.raises(ValueError):
        InterpolatedQuantileDistribution(LEVELS, [1, 2, 3])
    with pytest.raises(ValueError):
        InterpolatedQuantileDistribution(LEVELS, [1, 2, np.nan, 4, 5])


def test_readiness_uses_the_interpolated_cdf(dist):
    # at ticket creation (e = 0), p = P(T <= L)
    assert readiness_probability(dist, 4.1, 0.0).probability == pytest.approx(0.9)


# ----------------------------------------------------------------------------- M1 baseline


def _toy_frame():
    rng = np.random.default_rng(0)
    projector = rng.lognormal(np.log(1.5), 0.5, 200)
    hvac = rng.lognormal(np.log(5.0), 0.5, 200)
    rare = np.array([100.0] * 5)
    X = pd.DataFrame({"category": ["PROJECTOR"] * 200 + ["HVAC"] * 200 + ["RARE"] * 5})
    y = np.concatenate([projector, hvac, rare])
    return X, y, projector, hvac


def test_baseline_per_category_quantiles_match_numpy():
    X, y, projector, hvac = _toy_frame()
    model = PerCategoryBaseline(LEVELS, min_category_samples=20).fit(X, y)
    assert model.quantiles_for("PROJECTOR")[0] == pytest.approx(np.quantile(projector, LEVELS))
    assert model.quantiles_for("HVAC")[0] == pytest.approx(np.quantile(hvac, LEVELS))
    assert model.quantiles_for("HVAC")[1] is True


def test_small_unknown_and_unseen_categories_use_global_quantiles():
    X, y, *_ = _toy_frame()
    model = PerCategoryBaseline(LEVELS, min_category_samples=20).fit(X, y)
    global_q = list(np.quantile(y, LEVELS))
    for category in ("RARE", "UNKNOWN", "NEVER_SEEN", None):
        values, specific = model.quantiles_for(category)
        assert values == pytest.approx(global_q) and specific is False
    assert model.category_counts["RARE"] == 5


def test_baseline_ignores_censored_rows():
    X = pd.DataFrame({"category": ["A"] * 4})
    y = np.array([1.0, 2.0, 3.0, 50.0])
    model = PerCategoryBaseline([0.1, 0.5, 0.9], min_category_samples=1).fit(
        X, y, observed=np.array([1, 1, 1, 0])
    )
    assert model.n_train == 3
    assert model.quantiles_for("A")[0][1] == pytest.approx(2.0)


def test_baseline_distribution_matches_quantiles():
    X, y, projector, _ = _toy_frame()
    model = PerCategoryBaseline(LEVELS).fit(X, y)
    d = model.predict_frame(pd.DataFrame({"category": ["PROJECTOR"]}))[0]
    assert d.cdf(float(np.quantile(projector, 0.5))) == pytest.approx(0.5)


def test_unfitted_baseline_is_unavailable():
    with pytest.raises(ModelUnavailableError, match="not fitted"):
        PerCategoryBaseline(LEVELS).quantiles_for("PROJECTOR")


def test_baseline_save_load_roundtrip(tmp_path):
    X, y, *_ = _toy_frame()
    model = PerCategoryBaseline(LEVELS).fit(X, y)
    path = model.save(tmp_path)
    assert path.name == ARTIFACT_NAME
    payload = json.loads(path.read_text())
    assert set(payload["global"]) == {"q10", "q25", "q50", "q75", "q90"}
    loaded = PerCategoryBaseline.load(tmp_path)
    for category in ("PROJECTOR", "HVAC", "RARE"):
        assert loaded.quantiles_for(category)[0] == pytest.approx(
            model.quantiles_for(category)[0], abs=1e-6
        )


def test_missing_or_corrupt_artifact_is_unavailable(tmp_path):
    with pytest.raises(ModelUnavailableError, match="artifact missing"):
        PerCategoryBaseline.load(tmp_path)
    (tmp_path / ARTIFACT_NAME).write_text("{}")
    with pytest.raises(ModelUnavailableError, match="corrupt"):
        PerCategoryBaseline.load(tmp_path)


# ----------------------------------------------------------------------------- factory


def test_baseline_fitted_from_training_split(config):
    model = fit_baseline_from_training_data(config)
    assert model.n_train <= 1200  # training split only (observed rows)
    assert model.metadata["split"] == "train"
    assert set(model.category_quantiles) >= {"PROJECTOR", "HVAC", "LIGHTING"}


def test_artifact_and_on_the_fly_fit_agree(config, tmp_path):
    fitted = fit_baseline_from_training_data(config)
    fitted.save(tmp_path)
    cfg = config.model_copy(
        update={"paths": config.paths.model_copy(update={"models_dir": tmp_path})}
    )
    loaded = load_or_fit_baseline(cfg)
    assert loaded.quantiles_for("PROJECTOR")[0] == pytest.approx(
        fitted.quantiles_for("PROJECTOR")[0], abs=1e-6
    )


def test_missing_training_data_makes_baseline_unavailable(config, tmp_path):
    paths = config.paths.model_copy(
        update={"models_dir": tmp_path, "training_data_file": tmp_path / "absent.csv"}
    )
    with pytest.raises(ModelUnavailableError, match="no training data"):
        load_or_fit_baseline(config.model_copy(update={"paths": paths}))


@pytest.mark.parametrize("category", ["PROJECTOR", "HVAC", "LIGHTING", "POWER", "UNKNOWN"])
@pytest.mark.parametrize("hours_until", [0.5, 2.0, 4.0, 24.0])
def test_baseline_predictor_outputs_valid_values(baseline_config, category, hours_until):
    predictor = build_predictor(baseline_config)
    fv = FeatureVector(
        category=category, severity=3, priority=2, hour_of_day=10, day_of_week=2, is_weekend=0
    )
    pred = predictor.predict(fv, hours_until, elapsed_repair_hours=0.5)
    values = [pred.quantiles[k] for k in ("q10", "q25", "q50", "q75", "q90")]
    assert values == sorted(values)
    assert 0.0 <= pred.probability_ready <= 1.0
    assert pred.model_used == "per_category_baseline"
    assert pred.fallback_used is True  # no ML artifacts in this models directory
    # "artifact missing", or "import failed" where LightGBM cannot load
    assert pred.fallback_reason.startswith("lightgbm_quantile: ")
    assert "ngboost: artifact missing" in pred.fallback_reason


def test_readiness_increases_with_lead_time(baseline_config):
    predictor = build_predictor(baseline_config)
    fv = FeatureVector(
        category="PROJECTOR", severity=3, priority=2, hour_of_day=10, day_of_week=2, is_weekend=0
    )
    probs = [predictor.predict(fv, h, 1.0).probability_ready for h in (0.5, 1, 2, 4, 8, 24)]
    assert probs == sorted(probs)
