"""Business-rule validation that depends on evaluation time or configuration."""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

from recommendation_engine.schemas import ErrorCode, ImportanceSource, RecommendationRequest
from recommendation_engine.utils.validation import (
    EngineValidationError,
    hours_between,
    resolve_evaluation_time,
    resolve_importance,
    validate_timing,
)


@pytest.fixture
def request_model(sample_request_dict) -> RecommendationRequest:
    return RecommendationRequest.model_validate(sample_request_dict)


def test_hours_between_is_signed():
    a, b = datetime(2026, 9, 24, 10), datetime(2026, 9, 24, 14, 30)
    assert hours_between(a, b) == 4.5
    assert hours_between(b, a) == -4.5


# ----------------------------------------------------------------------------- importance


def test_explicit_importance_wins(request_model, config):
    assert resolve_importance(request_model.booking, config.event_importance) == (
        4,
        ImportanceSource.PROVIDED,
    )


def test_importance_from_event_type(sample_request_dict, config):
    sample_request_dict["booking"]["importance"] = None
    sample_request_dict["booking"]["event_type"] = "workshop"
    req = RecommendationRequest.model_validate(sample_request_dict)
    assert resolve_importance(req.booking, config.event_importance) == (
        2,
        ImportanceSource.EVENT_TYPE_MAPPING,
    )


def test_unknown_event_type_without_importance_is_rejected(sample_request_dict, config):
    sample_request_dict["booking"]["importance"] = None
    sample_request_dict["booking"]["event_type"] = "BOARD_RETREAT"
    req = RecommendationRequest.model_validate(sample_request_dict)
    with pytest.raises(EngineValidationError) as exc:
        resolve_importance(req.booking, config.event_importance)
    assert exc.value.code == ErrorCode.UNKNOWN_EVENT_TYPE


# ----------------------------------------------------------------------------- evaluation time


def test_override_beats_context_time(request_model):
    override = datetime(2026, 9, 24, 12)
    assert resolve_evaluation_time(request_model, override) == override


def test_context_time_used_when_no_override(request_model):
    assert resolve_evaluation_time(request_model) == datetime(2026, 9, 24, 10)


def test_clock_used_when_no_time_given(sample_request_dict):
    sample_request_dict["operational_context"]["evaluation_time"] = None
    req = RecommendationRequest.model_validate(sample_request_dict)
    fixed = datetime(2026, 9, 24, 11)
    assert resolve_evaluation_time(req, now=fixed) == fixed
    assert resolve_evaluation_time(req).tzinfo is None  # naive request -> naive clock


def test_aware_override_on_naive_request_rejected(request_model):
    with pytest.raises(EngineValidationError) as exc:
        resolve_evaluation_time(request_model, datetime(2026, 9, 24, 12, tzinfo=UTC))
    assert exc.value.code == ErrorCode.MIXED_TIMEZONES


# ----------------------------------------------------------------------------- timing


def test_normal_timing_has_no_warnings(request_model):
    assert validate_timing(request_model, datetime(2026, 9, 24, 10), booking_horizon_hours=72) == []


def test_ticket_created_after_evaluation_time_rejected(request_model):
    with pytest.raises(EngineValidationError) as exc:
        validate_timing(request_model, datetime(2026, 9, 24, 8), booking_horizon_hours=72)
    assert exc.value.code == ErrorCode.TICKET_IN_FUTURE


def test_booking_already_ended_rejected(request_model):
    with pytest.raises(EngineValidationError) as exc:
        validate_timing(request_model, datetime(2026, 9, 24, 16), booking_horizon_hours=72)
    assert exc.value.code == ErrorCode.BOOKING_ALREADY_ENDED


def test_booking_in_progress_warns(request_model):
    warnings = validate_timing(request_model, datetime(2026, 9, 24, 15), booking_horizon_hours=72)
    assert any("already started" in w for w in warnings)


def test_booking_beyond_horizon_warns(request_model):
    warnings = validate_timing(request_model, datetime(2026, 9, 24, 10), booking_horizon_hours=2)
    assert any("horizon" in w for w in warnings)
