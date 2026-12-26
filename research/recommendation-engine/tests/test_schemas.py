"""Pydantic request/response contracts."""

from __future__ import annotations

from datetime import UTC, datetime

import pandas as pd
import pytest
from pydantic import ValidationError

from recommendation_engine.schemas import (
    ActionType,
    CandidateRoomsSummary,
    Facility,
    FeatureVector,
    PreviousRecommendation,
    RecommendationFeedback,
    RecommendationRequest,
    RecommendationResponse,
    ReevaluationRequest,
    RepairTimePrediction,
    ScoredAction,
    quantile_key,
)
from recommendation_engine.schemas.prediction import quantile_level


def _error_types(exc: ValidationError) -> set[str]:
    return {e["type"] for e in exc.errors()}


# ----------------------------------------------------------------------------- request


def test_valid_request_parses(sample_request_dict):
    req = RecommendationRequest.model_validate(sample_request_dict)
    assert req.ticket.ticket_id == "T001"
    assert req.booking.attendees == 40
    assert req.affected_room_id == "ROOM_A"
    assert req.timezone_aware is False
    assert req.booking.duration_hours == 2.0


def test_tokens_are_normalised(sample_request_dict):
    sample_request_dict["booking"]["event_type"] = "investor pitch"
    equipment = ["whiteboard", " projector ", "PROJECTOR"]
    sample_request_dict["booking"]["required_equipment"] = equipment
    sample_request_dict["ticket"]["category"] = " projector "
    sample_request_dict["facilities"][1]["status"] = "active"
    req = RecommendationRequest.model_validate(sample_request_dict)
    assert req.booking.event_type == "INVESTOR_PITCH"
    assert req.booking.required_equipment == ["PROJECTOR", "WHITEBOARD"]
    assert req.ticket.category == "PROJECTOR"


@pytest.mark.parametrize("value", [None, "", "unknown", "N/A"])
def test_missing_category_becomes_none(sample_request_dict, value):
    sample_request_dict["ticket"]["category"] = value
    assert RecommendationRequest.model_validate(sample_request_dict).ticket.category is None


def test_missing_ticket_rejected(sample_request_dict):
    del sample_request_dict["ticket"]
    with pytest.raises(ValidationError) as exc:
        RecommendationRequest.model_validate(sample_request_dict)
    assert exc.value.errors()[0]["loc"] == ("ticket",)
    assert "missing" in _error_types(exc.value)


def test_booking_end_before_start_rejected(sample_request_dict):
    sample_request_dict["booking"]["end_time"] = "2026-09-24T13:00:00"
    with pytest.raises(ValidationError) as exc:
        RecommendationRequest.model_validate(sample_request_dict)
    assert "invalid_booking_time" in _error_types(exc.value)


def test_room_mismatch_rejected(sample_request_dict):
    sample_request_dict["booking"]["room_id"] = "ROOM_Z"
    with pytest.raises(ValidationError) as exc:
        RecommendationRequest.model_validate(sample_request_dict)
    assert "room_mismatch" in _error_types(exc.value)


def test_duplicate_facility_rejected(sample_request_dict):
    sample_request_dict["facilities"].append(dict(sample_request_dict["facilities"][1]))
    with pytest.raises(ValidationError) as exc:
        RecommendationRequest.model_validate(sample_request_dict)
    assert "duplicate_room" in _error_types(exc.value)


def test_mixed_timezones_rejected(sample_request_dict):
    sample_request_dict["ticket"]["created_at"] = "2026-09-24T09:00:00+01:00"
    with pytest.raises(ValidationError) as exc:
        RecommendationRequest.model_validate(sample_request_dict)
    assert "mixed_timezones" in _error_types(exc.value)


def test_aware_timestamps_converted_to_utc(sample_request_dict):
    sample_request_dict["ticket"]["created_at"] = "2026-09-24T09:00:00+05:30"
    sample_request_dict["booking"]["start_time"] = "2026-09-24T14:00:00+05:30"
    sample_request_dict["booking"]["end_time"] = "2026-09-24T16:00:00+05:30"
    sample_request_dict["operational_context"]["evaluation_time"] = "2026-09-24T10:00:00+05:30"
    req = RecommendationRequest.model_validate(sample_request_dict)
    assert req.timezone_aware is True
    assert req.ticket.created_at == datetime(2026, 9, 24, 3, 30, tzinfo=UTC)
    assert req.ticket.created_at.utcoffset().total_seconds() == 0


def test_unknown_field_rejected(sample_request_dict):
    sample_request_dict["booking"]["required_equipments"] = ["PROJECTOR"]  # typo
    with pytest.raises(ValidationError) as exc:
        RecommendationRequest.model_validate(sample_request_dict)
    assert "extra_forbidden" in _error_types(exc.value)


@pytest.mark.parametrize(
    ("section", "field", "value"),
    [
        ("ticket", "severity", 6),
        ("ticket", "priority", 0),
        ("booking", "attendees", 0),
        ("booking", "importance", 9),
    ],
)
def test_out_of_range_values_rejected(sample_request_dict, section, field, value):
    sample_request_dict[section][field] = value
    with pytest.raises(ValidationError):
        RecommendationRequest.model_validate(sample_request_dict)


def test_facilities_and_context_optional(sample_request_dict):
    del sample_request_dict["facilities"]
    del sample_request_dict["operational_context"]
    req = RecommendationRequest.model_validate(sample_request_dict)
    assert req.facilities == []
    assert req.operational_context.evaluation_time is None


def test_busy_interval_overlap():
    room = Facility.model_validate(
        {
            "room_id": "R",
            "capacity": 10,
            "busy_intervals": [{"start": "2026-09-24T13:00:00", "end": "2026-09-24T14:00:00"}],
        }
    )
    interval = room.busy_intervals[0]
    assert interval.overlaps(datetime(2026, 9, 24, 13, 30), datetime(2026, 9, 24, 15))
    # half-open: back-to-back bookings do not overlap
    assert not interval.overlaps(datetime(2026, 9, 24, 14), datetime(2026, 9, 24, 16))


def test_busy_interval_must_be_ordered():
    with pytest.raises(ValidationError):
        Facility.model_validate(
            {
                "room_id": "R",
                "capacity": 10,
                "busy_intervals": [{"start": "2026-09-24T14:00:00", "end": "2026-09-24T13:00:00"}],
            }
        )


# ----------------------------------------------------------------------------- prediction


def _prediction(**overrides) -> RepairTimePrediction:
    data = dict(
        model_requested="lightgbm_quantile",
        model_used="lightgbm_quantile",
        fallback_used=False,
        calibrated=False,
        quantiles={"q10": 0.8, "q25": 1.1, "q50": 1.8, "q75": 2.7, "q90": 4.1},
        median_hours=1.8,
        lower_bound_hours=0.8,
        upper_bound_hours=4.1,
        interval_level=0.8,
        probability_ready=0.61,
        hours_until_booking=4.0,
        elapsed_repair_hours=1.0,
        conditioned_on_elapsed=True,
    )
    data.update(overrides)
    return RepairTimePrediction(**data)


def test_valid_prediction():
    assert _prediction().probability_ready == 0.61


def test_unordered_quantiles_rejected():
    with pytest.raises(ValidationError, match="non-decreasing"):
        _prediction(quantiles={"q10": 2.0, "q50": 1.0, "q90": 4.1})


@pytest.mark.parametrize("p", [-0.1, 1.01])
def test_probability_out_of_range_rejected(p):
    with pytest.raises(ValidationError):
        _prediction(probability_ready=p)


def test_bounds_must_bracket_median():
    with pytest.raises(ValidationError, match="lower_bound_hours"):
        _prediction(lower_bound_hours=2.0)


def test_quantile_key_roundtrip():
    for tau in (0.05, 0.1, 0.25, 0.5, 0.75, 0.9):
        assert quantile_level(quantile_key(tau)) == pytest.approx(tau)
    assert quantile_key(0.1) == "q10"
    with pytest.raises(ValueError):
        quantile_key(1.0)


def test_feature_vector_to_frame_uses_nan_for_missing():
    fv = FeatureVector(
        category="PROJECTOR",
        severity=3,
        priority=2,
        hour_of_day=9,
        day_of_week=3,
        is_weekend=0,
    )
    frame = fv.to_frame(["category", "severity", "open_ticket_count"])
    assert list(frame.columns) == ["category", "severity", "open_ticket_count"]
    assert pd.isna(frame.loc[0, "open_ticket_count"])


# ----------------------------------------------------------------------------- response


def _action(rank: int, action: ActionType, cost: float, room: str | None = None) -> ScoredAction:
    return ScoredAction(rank=rank, action=action, room_id=room, expected_cost=cost, reason="r")


def _response(**overrides) -> RecommendationResponse:
    alternatives = [
        _action(1, ActionType.RELOCATE, 2.97, "ROOM_B"),
        _action(2, ActionType.REPAIR, 12.31),
    ]
    data = dict(
        recommendation_id="REC-abc",
        status="SUCCESS",
        engine_version="0.1.0",
        config_version="prototype-v1",
        config_fingerprint="0123456789ab",
        evaluated_at=datetime(2026, 9, 24, 10),
        generated_at=datetime(2026, 9, 24, 10),
        ticket_id="T001",
        booking_id="B001",
        affected_room_id="ROOM_A",
        recommended_action=alternatives[0],
        alternatives=alternatives,
        repair_prediction=_prediction(),
        candidate_rooms=CandidateRoomsSummary(feasible=["ROOM_B"], rejected=[]),
        ticket_category={"category_used": "PROJECTOR", "category_source": "PROVIDED"},
        booking_importance=4,
        importance_source="PROVIDED",
        explanation="text",
        next_reevaluation_at=datetime(2026, 9, 24, 10, 30),
    )
    data.update(overrides)
    return RecommendationResponse(**data)


def test_response_is_valid_and_requires_human_approval():
    resp = _response()
    assert resp.requires_human_approval is True
    assert resp.recommended_action.action == ActionType.RELOCATE


def test_response_recommended_must_be_rank_one():
    with pytest.raises(ValidationError, match="alternatives\\[0\\]"):
        _response(recommended_action=_action(1, ActionType.REPAIR, 12.31))


def test_response_ranks_must_be_consecutive():
    bad = [_action(1, ActionType.RELOCATE, 2.97, "ROOM_B"), _action(3, ActionType.REPAIR, 12.31)]
    with pytest.raises(ValidationError, match="ranked"):
        _response(alternatives=bad, recommended_action=bad[0])


def test_previous_recommendation_accepts_full_response_echo():
    echoed = _response().model_dump(mode="json")
    prev = PreviousRecommendation.model_validate(echoed)
    assert prev.recommended_action.action == ActionType.RELOCATE
    assert prev.recommended_action.room_id == "ROOM_B"
    assert prev.repair_prediction.probability_ready == 0.61
    assert prev.candidate_rooms.feasible == ["ROOM_B"]


def test_reevaluation_request_rejects_mixed_timezone_current_time(sample_request_dict):
    with pytest.raises(ValidationError) as exc:
        ReevaluationRequest.model_validate(
            {"request": sample_request_dict, "current_time": "2026-09-24T12:00:00Z"}
        )
    assert "mixed_timezones" in _error_types(exc.value)


def test_reevaluation_request_valid(sample_request_dict):
    req = ReevaluationRequest.model_validate(
        {"request": sample_request_dict, "current_time": "2026-09-24T12:00:00"}
    )
    assert req.previous_recommendation is None


# ----------------------------------------------------------------------------- feedback


def test_feedback_schema():
    fb = RecommendationFeedback.model_validate(
        {
            "recommendation_id": "REC-001",
            "selected_action": "RELOCATE",
            "admin_action": "ACCEPT",
            "actual_outcome": "Meeting held in ROOM_B",
            "timestamp": "2026-09-24T10:05:00",
        }
    )
    assert fb.selected_action == ActionType.RELOCATE


def test_feedback_rejects_unknown_admin_action():
    with pytest.raises(ValidationError):
        RecommendationFeedback.model_validate(
            {
                "recommendation_id": "REC-001",
                "selected_action": "RELOCATE",
                "admin_action": "AUTO_EXECUTE",
                "timestamp": "2026-09-24T10:05:00",
            }
        )
