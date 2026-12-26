"""Shared fixtures."""

from __future__ import annotations

import copy
import json
from collections.abc import Callable
from datetime import datetime
from typing import Any

import pytest

from recommendation_engine.config import EngineConfig, load_config
from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.preprocessing import require_module
from recommendation_engine.schemas import RecommendationRequest, RepairTimePrediction


def _lightgbm_status() -> tuple[bool, str]:
    try:
        require_module("lightgbm_quantile", "lightgbm")
    except ModelUnavailableError as exc:
        return False, exc.reason
    return True, ""


# LightGBM needs the OpenMP runtime on macOS. Where it cannot load, tests of LightGBM-specific
# behaviour are skipped (with this reason) and the rest assert the documented fallback instead.
LIGHTGBM_AVAILABLE, LIGHTGBM_REASON = _lightgbm_status()
requires_lightgbm = pytest.mark.skipif(
    not LIGHTGBM_AVAILABLE,
    reason=f"LightGBM unavailable ({LIGHTGBM_REASON[:70]}...); see README 'Installation'",
)
EXPECTED_ACTIVE_MODEL = "lightgbm_quantile" if LIGHTGBM_AVAILABLE else "ngboost"
LIGHTGBM_DEPENDENT = {"lightgbm_quantile", "mapie_conformal", "lightgbm_quantile+mapie_conformal"}

_SAMPLE_REQUEST: dict[str, Any] = {
    "ticket": {
        "ticket_id": "T001",
        "category": "PROJECTOR",
        "subcategory": "DISPLAY_FAILURE",
        "severity": 3,
        "priority": 2,
        "description": "Projector is not displaying",
        "room_id": "ROOM_A",
        "created_at": "2026-09-24T09:00:00",
    },
    "booking": {
        "booking_id": "B001",
        "room_id": "ROOM_A",
        "start_time": "2026-09-24T14:00:00",
        "end_time": "2026-09-24T16:00:00",
        "event_type": "INVESTOR_PITCH",
        "importance": 4,
        "attendees": 40,
        "required_equipment": ["PROJECTOR", "WHITEBOARD"],
    },
    "facilities": [
        {
            "room_id": "ROOM_A",
            "capacity": 50,
            "floor": 1,
            "equipment": ["PROJECTOR", "WHITEBOARD"],
            "status": "ACTIVE",
            "available": False,
        },
        {
            "room_id": "ROOM_B",
            "capacity": 60,
            "floor": 2,
            "equipment": ["PROJECTOR", "WHITEBOARD"],
            "status": "ACTIVE",
            "available": True,
        },
    ],
    "operational_context": {
        "open_ticket_count": 4,
        "technicians_available": 2,
        "evaluation_time": "2026-09-24T10:00:00",
    },
}


@pytest.fixture
def sample_request_dict() -> dict[str, Any]:
    """A fresh, mutable copy of the spec's example request (plus ROOM_A and an evaluation time)."""
    return copy.deepcopy(_SAMPLE_REQUEST)


@pytest.fixture(scope="session")
def config() -> EngineConfig:
    return load_config()


# ----------------------------------------------------------------------------- Phase 3 helpers


def make_prediction(p: float, **overrides: Any) -> RepairTimePrediction:
    """A RepairTimePrediction with a chosen readiness probability (decision tests need no model)."""
    data: dict[str, Any] = dict(
        model_requested="per_category_baseline",
        model_used="per_category_baseline",
        fallback_used=False,
        calibrated=False,
        quantiles={"q10": 0.5, "q25": 1.0, "q50": 1.5, "q75": 2.5, "q90": 4.0},
        median_hours=1.5,
        lower_bound_hours=0.5,
        upper_bound_hours=4.0,
        interval_level=0.8,
        probability_ready=p,
        hours_until_booking=4.0,
        elapsed_repair_hours=1.0,
        conditioned_on_elapsed=True,
    )
    data.update(overrides)
    return RepairTimePrediction(**data)


@pytest.fixture
def sample_request(sample_request_dict) -> RecommendationRequest:
    return RecommendationRequest.model_validate(sample_request_dict)


@pytest.fixture(scope="session")
def example_request_dict(config) -> dict[str, Any]:
    """examples/sample_request.json (all ten synthetic rooms with busy intervals)."""
    return json.loads((config.examples_dir / "sample_request.json").read_text())


def derive_config(config: EngineConfig, updates: dict[str, Any]) -> EngineConfig:
    """A validated copy of ``config`` with nested ``updates`` merged in."""

    def merge(base: dict[str, Any], extra: dict[str, Any]) -> dict[str, Any]:
        out = dict(base)
        for key, value in extra.items():
            out[key] = merge(out[key], value) if isinstance(value, dict) and key in out else value
        return out

    data = merge(config.model_dump(), updates)
    data["project_root"] = config.project_root
    return EngineConfig.model_validate(data)


@pytest.fixture(scope="session")
def baseline_config(config, tmp_path_factory) -> EngineConfig:
    """Config whose models directory is EMPTY: only the baseline (fitted from data) is usable."""
    empty = tmp_path_factory.mktemp("no_models")
    return derive_config(
        config, {"paths": {"models_dir": empty, "feedback_log": empty / "feedback.jsonl"}}
    )


@pytest.fixture(scope="session")
def service(baseline_config):
    """A real service using only the baseline fitted from the committed synthetic data."""
    from recommendation_engine.service.recommendation_service import RecommendationService

    return RecommendationService(baseline_config, clock=lambda: datetime(2026, 9, 24, 10, 0))


@pytest.fixture(scope="session")
def fast_config(config, tmp_path_factory) -> EngineConfig:
    """Config with small hyper-parameters and temporary models/results directories."""
    root = tmp_path_factory.mktemp("trained")
    return derive_config(
        config,
        {
            "paths": {
                "models_dir": root / "models",
                "results_dir": root / "results",
                "feedback_log": root / "results" / "feedback.jsonl",
            },
            "models": {
                "lightgbm": {"n_estimators": 80},
                "ngboost": {"n_estimators": 120, "learning_rate": 0.05},
                "random_survival_forest": {"n_estimators": 25},
            },
        },
    )


@pytest.fixture(scope="session")
def trained(fast_config) -> dict[str, Any]:
    """Train every model once per test session (about 5 s)."""
    from recommendation_engine.training import train_all

    return train_all(fast_config, make_plots=True)


@pytest.fixture(scope="session")
def trained_service(fast_config, trained):
    from recommendation_engine.service.recommendation_service import RecommendationService

    return RecommendationService(fast_config, clock=lambda: datetime(2026, 9, 24, 10, 0))


@pytest.fixture
def prediction_factory() -> Callable[..., RepairTimePrediction]:
    return make_prediction
