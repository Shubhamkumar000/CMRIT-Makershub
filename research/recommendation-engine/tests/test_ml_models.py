"""Research models M2-M7: training, persistence, the unified interface, fallback and calibration.

Uses the session fixture ``trained`` (all models trained once with small hyper-parameters into a
temporary directory), so nothing depends on the contents of the repository's models/ folder.
"""

from __future__ import annotations

import shutil

import numpy as np
import pytest

from conftest import LIGHTGBM_AVAILABLE, LIGHTGBM_DEPENDENT, derive_config, requires_lightgbm
from recommendation_engine.data.loader import load_historical_tickets, temporal_split
from recommendation_engine.features.feature_builder import build_feature_frame
from recommendation_engine.prediction import preprocessing
from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.category_classifier import CategoryClassifier
from recommendation_engine.prediction.conformal import MapieConformalCalibrator, symmetric_pairs
from recommendation_engine.prediction.decision_tree import DecisionTreeModel
from recommendation_engine.prediction.distribution import (
    LogNormalDistribution,
    SurvivalStepDistribution,
)
from recommendation_engine.prediction.factory import build_predictor
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.ngboost_model import NGBoostModel
from recommendation_engine.prediction.preprocessing import TabularEncoder, require_module
from recommendation_engine.prediction.survival_model import RandomSurvivalForestModel
from recommendation_engine.schemas import CategorySource, FeatureVector, RecommendationRequest

ML = [DecisionTreeModel, LightGBMQuantileModel, NGBoostModel, RandomSurvivalForestModel]
ML_PARAMS = [
    pytest.param(cls, id=cls.name, marks=requires_lightgbm if cls is LightGBMQuantileModel else ())
    for cls in ML
]
FEATURES = FeatureVector(
    category="PROJECTOR",
    subcategory="LAMP_FAILURE",
    severity=3,
    priority=2,
    hour_of_day=10,
    day_of_week=2,
    is_weekend=0,
    open_ticket_count=4,
    technicians_available=2,
    workload_ratio=2.0,
)


@pytest.fixture(scope="module")
def split_frames(fast_config):
    df, _ = load_historical_tickets(fast_config.training_data_file)
    split = temporal_split(df, fast_config.split)
    cols = fast_config.features.columns
    return split, {
        "train": build_feature_frame(split.train, cols),
        "calibration": build_feature_frame(split.calibration, cols),
        "test": build_feature_frame(split.test, cols),
    }


# ----------------------------------------------------------------------------- training


def test_every_model_trained_and_saved(trained, fast_config):
    artifacts = {
        "per_category_baseline": "per_category_baseline.json",
        "decision_tree": "decision_tree.joblib",
        "lightgbm_quantile": "lightgbm_quantile.joblib",
        "ngboost": "ngboost.joblib",
        "random_survival_forest": "random_survival_forest.joblib",
        "mapie_conformal": "mapie_conformal.joblib",
        "category_classifier": "category_classifier.joblib",
    }
    for name, filename in artifacts.items():
        status = trained["models"][name]
        path = fast_config.models_dir / filename
        if name in LIGHTGBM_DEPENDENT and not LIGHTGBM_AVAILABLE:
            assert status.startswith("SKIPPED: ") and not path.exists(), (name, status)
        else:
            assert status == "TRAINED" and path.is_file(), (name, status)


@pytest.mark.parametrize("cls", ML_PARAMS)
def test_model_loads_and_predicts_valid_distributions(trained, fast_config, split_frames, cls):
    model = cls.load(fast_config.models_dir)
    assert model.signature and model.metadata["data_sha256"]
    dists = model.predict_frame(split_frames[1]["test"].head(25))
    levels = fast_config.prediction.quantile_levels
    for d in dists:
        q = [d.quantile(t) for t in levels]
        assert q == sorted(q) and q[0] > 0
        for h in (0.5, 2.0, 4.0, 24.0):
            assert 0.0 <= d.cdf(h) <= 1.0
        assert d.cdf(1.0) <= d.cdf(4.0)


def test_training_is_deterministic(fast_config, split_frames):
    split, frames = split_frames
    y, o = split.train["repair_hours"].to_numpy(), split.train["observed"].to_numpy()
    test = frames["test"].head(40)
    classes = [DecisionTreeModel, NGBoostModel] + (
        [LightGBMQuantileModel] if LIGHTGBM_AVAILABLE else []
    )
    for cls in classes:
        a = cls.from_config(fast_config).fit(frames["train"], y, o).predict_frame(test)
        b = cls.from_config(fast_config).fit(frames["train"], y, o).predict_frame(test)
        assert [d.quantile(0.5) for d in a] == [d.quantile(0.5) for d in b], cls.name


def test_unfitted_model_is_unavailable(fast_config, split_frames):
    with pytest.raises(ModelUnavailableError, match="not fitted"):
        LightGBMQuantileModel.from_config(fast_config).predict_frame(split_frames[1]["test"])


def test_missing_artifact_is_unavailable(tmp_path):
    for cls in ML:
        with pytest.raises(ModelUnavailableError, match="artifact missing|import failed"):
            cls.load(tmp_path)


def test_artifact_for_another_model_is_rejected(trained, fast_config, tmp_path):
    shutil.copy(fast_config.models_dir / "decision_tree.joblib", tmp_path / "ngboost.joblib")
    with pytest.raises(ModelUnavailableError, match="does not belong"):
        NGBoostModel.load(tmp_path)


# ----------------------------------------------------------------------------- individual models


def test_decision_tree_is_shallow_and_printable(trained, fast_config):
    tree = DecisionTreeModel.load(fast_config.models_dir)
    assert tree.tree.get_depth() <= fast_config.models.decision_tree.max_depth
    rules = tree.rules()
    assert "leaf" in rules and "|---" in rules
    assert (fast_config.results_dir / "decision_tree_rules.txt").is_file()


@requires_lightgbm
def test_lightgbm_exposes_raw_quantiles(trained, fast_config, split_frames):
    model = LightGBMQuantileModel.load(fast_config.models_dir)
    log_q = model.predict_log_quantiles(split_frames[1]["test"].head(10))
    assert log_q.shape == (10, len(fast_config.prediction.quantile_levels))


def test_ngboost_uses_exact_lognormal_cdf(trained, fast_config, split_frames):
    model = NGBoostModel.load(fast_config.models_dir)
    mu, sigma = model.predict_params(split_frames[1]["test"].head(5))
    dists = model.predict_frame(split_frames[1]["test"].head(5))
    assert all(isinstance(d, LogNormalDistribution) for d in dists)
    assert (sigma > 0).all()
    assert dists[0].cdf(float(np.exp(mu[0]))) == pytest.approx(0.5)


def test_survival_forest_uses_censored_tickets(trained, fast_config, split_frames):
    model = RandomSurvivalForestModel.load(fast_config.models_dir)
    assert model.supports_censoring is True
    assert model.metadata["n_censored"] > 0
    d = model.predict_frame(split_frames[1]["test"].head(1))[0]
    assert isinstance(d, SurvivalStepDistribution)
    assert 0.0 < d.max_identified_level <= 1.0
    assert len(model.risk_scores(split_frames[1]["test"].head(3))) == 3


def test_tabular_encoder_handles_unknown_categories_and_missing_values():
    import pandas as pd

    enc = TabularEncoder(["category"], ["open_ticket_count"]).fit(
        pd.DataFrame({"category": ["A", "B"], "open_ticket_count": [1.0, 3.0]})
    )
    frame = pd.DataFrame({"category": ["C"], "open_ticket_count": [np.nan]})
    assert np.isnan(enc.ordinal(frame)[0, 0])
    onehot = enc.onehot(frame)[0]
    assert list(onehot) == [0.0, 0.0, 2.0, 1.0]  # unknown -> zeros; median 2.0; missing flag
    assert enc.onehot_feature_names == [
        "category=A",
        "category=B",
        "open_ticket_count",
        "open_ticket_count_missing",
    ]


# ----------------------------------------------------------------------------- M4 conformal


def test_symmetric_pairs():
    assert symmetric_pairs([0.1, 0.25, 0.5, 0.75, 0.9]) == [(0.1, 0.9, 0.8), (0.25, 0.75, 0.5)]


@requires_lightgbm
def test_conformal_matches_mapie_predict_interval(trained, fast_config, split_frames):
    """Stored corrections must reproduce MAPIE's own intervals on unseen (test) rows."""
    from mapie.regression import ConformalizedQuantileRegressor

    split, frames = split_frames
    base = LightGBMQuantileModel.load(fast_config.models_dir)
    calibrator = MapieConformalCalibrator.load(fast_config.models_dir)
    mask = split.calibration["observed"].to_numpy() == 1
    X_cal = base.encode(frames["calibration"])[mask]
    y_cal = np.log(np.maximum(split.calibration["repair_hours"].to_numpy()[mask], 0.05))
    regs = base.regressors
    cqr = ConformalizedQuantileRegressor(
        estimator=[regs[0.1], regs[0.9], regs[0.5]], confidence_level=0.8, prefit=True
    ).conformalize(X_cal, y_cal)
    X_test = base.encode(frames["test"].head(30))
    _, intervals = cqr.predict_interval(X_test)
    raw = base.predict_log_quantiles(frames["test"].head(30))
    for i in range(30):
        adjusted = calibrator.calibrate_log_quantiles(raw[i])
        # compare against MAPIE where no rearrangement was needed
        if np.all(np.diff(raw[i]) > 0) and np.all(np.diff(adjusted) > 0):
            assert adjusted[0] == pytest.approx(intervals[i, 0, 0], abs=1e-9)
            assert adjusted[-1] == pytest.approx(intervals[i, 1, 0], abs=1e-9)


@requires_lightgbm
def test_calibration_improves_calibration_set_coverage(trained, fast_config):
    meta = MapieConformalCalibrator.load(fast_config.models_dir).metadata
    cov = meta["calibration_coverage"]["0.80"]
    assert abs(cov["calibrated"] - 0.8) <= abs(cov["raw"] - 0.8)


@requires_lightgbm
def test_predictor_uses_calibrated_lightgbm_by_default(trained, fast_config):
    pred = build_predictor(fast_config).predict(FEATURES, 4.0, 1.0)
    assert (pred.model_requested, pred.model_used) == ("lightgbm_quantile", "lightgbm_quantile")
    assert pred.fallback_used is False and pred.calibrated is True


@requires_lightgbm
def test_calibrator_for_another_lightgbm_artifact_is_refused(trained, fast_config, tmp_path):
    shutil.copytree(fast_config.models_dir, tmp_path, dirs_exist_ok=True)
    stale = MapieConformalCalibrator.load(tmp_path)
    stale.base_signature = "someone-elses-model"
    stale.save(tmp_path)
    cfg = derive_config(fast_config, {"paths": {"models_dir": tmp_path}})
    predictor = build_predictor(cfg)
    pred = predictor.predict(FEATURES, 4.0, 1.0)
    assert pred.model_used == "lightgbm_quantile" and pred.calibrated is False
    ok, reason = predictor.calibrator_status()
    assert ok is False and "different LightGBM artifact" in reason


# ----------------------------------------------------------------------------- fallback chain


def _copy_without(fast_config, tmp_path, *names):
    shutil.copytree(fast_config.models_dir, tmp_path, dirs_exist_ok=True)
    for name in names:
        (tmp_path / name).unlink(missing_ok=True)
    return derive_config(fast_config, {"paths": {"models_dir": tmp_path}})


def test_fallback_to_ngboost_when_lightgbm_missing(trained, fast_config, tmp_path):
    cfg = _copy_without(fast_config, tmp_path, "lightgbm_quantile.joblib")
    pred = build_predictor(cfg).predict(FEATURES, 4.0, 1.0)
    assert pred.model_used == "ngboost" and pred.fallback_used is True
    expected = (
        "lightgbm_quantile: artifact missing (lightgbm_quantile.joblib)"
        if LIGHTGBM_AVAILABLE
        else "lightgbm_quantile: lightgbm import failed"
    )
    assert pred.fallback_reason.startswith(expected)
    assert pred.calibrated is False  # conformal layer only applies to LightGBM


def test_fallback_to_baseline_when_ml_models_missing(trained, fast_config, tmp_path):
    cfg = _copy_without(fast_config, tmp_path, "lightgbm_quantile.joblib", "ngboost.joblib")
    pred = build_predictor(cfg).predict(FEATURES, 4.0, 1.0)
    assert pred.model_used == "per_category_baseline" and pred.fallback_used is True


def test_library_import_failure_is_reported(trained, fast_config, monkeypatch):
    real = preprocessing.importlib.import_module

    def broken(name, *args, **kwargs):
        if name == "lightgbm":
            raise OSError("dlopen(lib_lightgbm.dylib): Library not loaded: libomp.dylib")
        return real(name, *args, **kwargs)

    monkeypatch.setattr(preprocessing.importlib, "import_module", broken)
    with pytest.raises(ModelUnavailableError, match="lightgbm import failed"):
        require_module("lightgbm_quantile", "lightgbm")
    pred = build_predictor(fast_config).predict(FEATURES, 4.0, 1.0)
    assert pred.model_used == "ngboost"
    assert "lightgbm import failed" in pred.fallback_reason


def test_experimental_survival_model_can_be_selected_explicitly(trained, fast_config):
    pred = build_predictor(fast_config).predict(
        FEATURES, 4.0, 1.0, model_name="random_survival_forest"
    )
    assert pred.model_used == "random_survival_forest" and pred.fallback_used is False
    assert 0.0 <= pred.probability_ready <= 1.0


# ----------------------------------------------------------------------------- M7 classifier


def test_classifier_predicts_category_with_confidence(trained, fast_config):
    clf = CategoryClassifier.load(fast_config.models_dir)
    guess = clf.predict("The projector lamp has blown")
    assert guess.predicted_category == "PROJECTOR" and 0.6 <= guess.confidence <= 1.0
    vague = clf.predict("Something is not working")
    assert vague.confidence < fast_config.classifier.min_confidence
    assert "UNKNOWN" not in clf.classes


def test_service_fills_missing_category_only_when_confident(trained_service, sample_request_dict):
    sample_request_dict["ticket"].update(category=None, description="Air conditioning not cooling")
    resp = trained_service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    info = resp.ticket_category
    assert (info.category_used, info.category_source) == ("HVAC", CategorySource.CLASSIFIER)
    assert info.classifier_confidence >= 0.6
    assert any("inferred HVAC" in w for w in resp.warnings)

    sample_request_dict["ticket"]["description"] = "Please send a technician"
    resp = trained_service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    assert resp.ticket_category.category_source == CategorySource.UNKNOWN
    assert resp.ticket_category.classifier_confidence is not None
    assert any("below the 60% confidence threshold" in w for w in resp.warnings)


def test_provided_category_is_never_overridden(trained_service, sample_request_dict):
    sample_request_dict["ticket"].update(category="LIGHTING", description="Projector lamp blown")
    resp = trained_service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    assert resp.ticket_category.category_used == "LIGHTING"
    assert resp.ticket_category.category_source == CategorySource.PROVIDED


def test_missing_classifier_is_reported(service, sample_request_dict):
    sample_request_dict["ticket"].update(category=None, description="Air conditioning broken")
    resp = service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    assert resp.ticket_category.category_source == CategorySource.UNKNOWN
    assert any("classifier is unavailable" in w for w in resp.warnings)


def test_model_statuses_cover_every_component(trained_service):
    statuses = {s.name: s for s in trained_service.model_statuses()}
    assert set(statuses) == {
        "per_category_baseline",
        "decision_tree",
        "lightgbm_quantile",
        "ngboost",
        "random_survival_forest",
        "mapie_conformal",
        "category_classifier",
    }
    for name, status in statuses.items():
        expected = LIGHTGBM_AVAILABLE or name not in LIGHTGBM_DEPENDENT
        assert status.available is expected, (name, status.reason)
    assert statuses["random_survival_forest"].role == "experimental"
    assert statuses["random_survival_forest"].in_fallback_chain is False
    assert statuses["mapie_conformal"].role == "calibration"
