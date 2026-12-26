"""Evaluation metrics (hand-computed values) and the evaluation report."""

from __future__ import annotations

import json

import numpy as np
import pytest

from conftest import LIGHTGBM_AVAILABLE, LIGHTGBM_DEPENDENT
from recommendation_engine.evaluation import metrics as m
from recommendation_engine.evaluation.evaluate import CALIBRATED_NAME, evaluate_saved_models
from recommendation_engine.prediction.distribution import (
    InterpolatedQuantileDistribution,
    LogNormalDistribution,
    numerical_crps,
)

# ----------------------------------------------------------------------------- metric functions


def test_pinball_loss():
    # y=3, q=2, tau=0.9 -> 0.9*1 = 0.9 ; y=1, q=2 -> (0.9-1)*(-1) = 0.1
    assert m.pinball_loss(np.array([3.0, 1.0]), np.array([2.0, 2.0]), 0.9) == pytest.approx(0.5)
    assert m.pinball_loss(np.array([2.0]), np.array([2.0]), 0.5) == 0.0


def test_interval_metrics():
    y = np.array([1.0, 2.0, 3.0, 10.0])
    assert m.interval_coverage(y, np.full(4, 1.5), np.full(4, 5.0)) == 0.5
    assert m.interval_width(np.array([1.0, 2.0]), np.array([3.0, 6.0])) == 3.0
    assert m.mean_absolute_error(np.array([1.0, 3.0]), np.array([2.0, 2.0])) == 1.0


def test_brier_score():
    assert m.brier_score(np.array([1.0, 0.0, 0.5]), np.array([1.0, 1.0, 0.0])) == pytest.approx(
        (0 + 1 + 0.25) / 3
    )


def test_readiness_outcomes_handle_censoring():
    durations = np.array([1.0, 5.0, 2.0, 6.0])
    observed = np.array([1, 1, 0, 0])  # last two censored at 2h and 6h
    outcome, known = m.readiness_outcomes(durations, observed, horizon=4.0)
    assert list(outcome) == [1.0, 0.0, 0.0, 0.0]
    # censored at 2h: unknown whether done by 4h -> excluded; censored at 6h: surely not done
    assert list(known) == [True, True, False, True]


def test_concordance_index():
    durations = np.array([1.0, 2.0, 3.0, 4.0])
    observed = np.array([1, 1, 1, 1])
    assert m.concordance_index(durations, observed, -durations) == pytest.approx(1.0)
    assert m.concordance_index(durations, observed, durations) == pytest.approx(0.0)
    assert m.concordance_index(durations, np.zeros(4), durations) == m.NOT_AVAILABLE


def test_reliability_curve():
    curve = m.reliability_curve(np.array([0.05, 0.07, 0.95]), np.array([0.0, 1.0, 1.0]), bins=10)
    assert [c["n"] for c in curve] == [2, 1]
    assert curve[0]["observed_frequency"] == 0.5


def test_classification_metrics():
    result = m.classification_metrics(["A", "A", "B", "B"], ["A", "B", "B", "B"])
    assert result["accuracy"] == 0.75
    assert result["macro_f1"] == pytest.approx((2 / 3 + 0.8) / 2)


@pytest.mark.parametrize("y", [0.05, 0.5, 2.0, 10.0, 40.0])
def test_numerical_crps_matches_lognormal_closed_form(y):
    d = LogNormalDistribution(np.log(2.0), 0.7)
    assert numerical_crps(d, y) == pytest.approx(d.crps(y), abs=1e-3)


def test_crps_of_point_like_forecast_is_absolute_error():
    d = InterpolatedQuantileDistribution([0.1, 0.5, 0.9], [2.0, 2.0, 2.0])
    assert numerical_crps(d, 5.0) == pytest.approx(3.0, abs=1e-2)


# ----------------------------------------------------------------------------- report


def test_training_writes_all_result_files(trained, fast_config):
    results = fast_config.results_dir
    for name in ("metrics.json", "metrics.md", "training_report.json", "decision_tree_rules.txt"):
        assert (results / name).is_file(), name
    plots = trained["evaluation"]["plots"]
    assert plots and all((results / "plots" / p).is_file() for p in plots)
    report = json.loads((results / "training_report.json").read_text())
    assert report["data"]["split"]["train"]["rows"] == 1200
    assert report["random_seed"] == fast_config.reproducibility.random_seed


def test_metrics_are_finite_or_explicitly_not_available(trained):
    repair = trained["evaluation"]["repair_time_models"]
    assert set(repair) == {
        "per_category_baseline",
        "decision_tree",
        "lightgbm_quantile",
        "ngboost",
        "random_survival_forest",
        CALIBRATED_NAME,
    }
    for name, r in repair.items():
        if name in LIGHTGBM_DEPENDENT and not LIGHTGBM_AVAILABLE:
            assert r["status"] == m.NOT_AVAILABLE and r["reason"], name
            continue
        assert r["status"] == "EVALUATED", name
        assert np.isfinite(r["pinball_loss_mean"]) and np.isfinite(r["mae_median_hours"])
        for iv in r["intervals"].values():
            assert 0.0 <= iv["coverage"] <= 1.0 and iv["mean_width_hours"] > 0
        for b in r["readiness_brier"].values():
            assert 0.0 <= b["brier"] <= 1.0 and b["n"] > 0
        assert r["crps_mean_hours"] == m.NOT_AVAILABLE or np.isfinite(r["crps_mean_hours"])
        assert r["c_index"] == m.NOT_AVAILABLE or 0.0 <= r["c_index"] <= 1.0
    assert repair["random_survival_forest"]["crps_mean_hours"] == m.NOT_AVAILABLE
    assert repair["ngboost"]["crps_method"] == "closed form (log-normal)"


def test_classifier_metrics_reported(trained):
    c = trained["evaluation"]["category_classifier"]
    assert c["status"] == "EVALUATED"
    assert 0.0 <= c["accuracy"] <= 1.0 and 0.0 <= c["macro_f1"] <= 1.0


def test_missing_artifacts_are_reported_not_fabricated(config, tmp_path):
    from conftest import derive_config

    cfg = derive_config(
        config, {"paths": {"models_dir": tmp_path / "empty", "results_dir": tmp_path / "res"}}
    )
    report = evaluate_saved_models(cfg, make_plots=False)
    for name, r in report["repair_time_models"].items():
        assert r["status"] == m.NOT_AVAILABLE and r["reason"], name
    assert report["category_classifier"]["status"] == m.NOT_AVAILABLE
    assert "NOT AVAILABLE" in (tmp_path / "res" / "metrics.md").read_text()


def test_metrics_markdown_is_labelled_synthetic(trained, fast_config):
    text = (fast_config.results_dir / "metrics.md").read_text()
    assert "SYNTHETIC" in text and "| lightgbm_quantile |" in text
