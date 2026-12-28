"""Re-evaluation: changed time / availability / status can change the recommendation, and the
change summary states exactly what changed (spec section 18)."""

from __future__ import annotations

import copy
from datetime import datetime

import pytest

from recommendation_engine.schemas import (
    ActionType,
    PreviousRecommendation,
    RecommendationRequest,
    RecommendationStatus,
)

T0 = datetime(2026, 9, 24, 10, 0)


def _request(data) -> RecommendationRequest:
    return RecommendationRequest.model_validate(data)


def _previous(response) -> PreviousRecommendation:
    """What a caller would send back: the full previous response, echoed as JSON."""
    return PreviousRecommendation.model_validate(response.model_dump(mode="json"))


@pytest.fixture
def example(example_request_dict):
    return copy.deepcopy(example_request_dict)


def test_reevaluation_without_previous_has_no_summary(service, example):
    result = service.reevaluate(_request(example), T0)
    assert result.change_summary is None and result.previous_recommendation_id is None
    assert result.recommendation.evaluated_at == T0


def test_current_time_overrides_request_evaluation_time(service, example):
    later = datetime(2026, 9, 24, 12, 0)
    result = service.reevaluate(_request(example), later)
    assert result.recommendation.evaluated_at == later
    assert result.recommendation.repair_prediction.hours_until_booking == 2.0


def test_nothing_changed(service, example):
    first = service.recommend(_request(example))
    result = service.reevaluate(_request(example), T0, _previous(first))
    s = result.change_summary
    assert s.action_changed is False and s.probability_ready_delta == 0.0
    assert s.rooms_no_longer_feasible == [] and s.rooms_newly_feasible == []
    assert any("unchanged" in r for r in s.reasons)
    assert result.previous_recommendation_id == first.recommendation_id


def test_room_becoming_unavailable_changes_recommendation(service, example):
    first = service.recommend(_request(example))
    assert (first.recommended_action.action, first.recommended_action.room_id) == (
        ActionType.RELOCATE,
        "ROOM_C",
    )
    room_c = next(f for f in example["facilities"] if f["room_id"] == "ROOM_C")
    room_c["busy_intervals"].append({"start": "2026-09-24T14:00:00", "end": "2026-09-24T15:00:00"})
    result = service.reevaluate(_request(example), T0, _previous(first))
    s = result.change_summary
    assert result.recommendation.recommended_action.room_id == "ROOM_B"
    assert s.action_changed is True and s.rooms_no_longer_feasible == ["ROOM_C"]
    assert any("ROOM_C is no longer feasible (booked 14:00-15:00)" in r for r in s.reasons)
    assert any("to relocating to ROOM_B" in r for r in s.reasons)


def test_room_becoming_available_is_reported(service, example):
    room_b = next(f for f in example["facilities"] if f["room_id"] == "ROOM_B")
    room_b["available"] = False
    first = service.recommend(_request(example))
    room_b["available"] = True
    result = service.reevaluate(_request(example), T0, _previous(first))
    assert result.change_summary.rooms_newly_feasible == ["ROOM_B"]
    assert "ROOM_B is newly feasible." in result.change_summary.reasons


def test_passing_time_lowers_readiness_and_flips_to_reschedule(service, example):
    example["facilities"] = []  # no rooms: the choice is between waiting and rescheduling
    first = service.recommend(_request(example))
    later = datetime(2026, 9, 24, 13, 45)
    result = service.reevaluate(_request(example), later, _previous(first))
    s = result.change_summary
    assert s.probability_ready_current < s.probability_ready_previous
    assert s.new_action == ActionType.RESCHEDULE
    assert any("Evaluation time advanced by 3.8 h (10:00 -> 13:45)" in r for r in s.reasons)


def test_repair_resolved_changes_recommendation_to_repair(service, example):
    first = service.recommend(_request(example))
    example["ticket"]["status"] = "RESOLVED"
    result = service.reevaluate(_request(example), datetime(2026, 9, 24, 11), _previous(first))
    rec = result.recommendation
    assert rec.status == RecommendationStatus.REPAIR_RESOLVED
    assert rec.recommended_action.action == ActionType.REPAIR
    assert rec.recommended_action.expected_cost == 0.0
    assert any("now RESOLVED" in r for r in result.change_summary.reasons)


def test_technician_workload_changes_prediction(trained_service, example):
    """With a workload-aware model, more open tickets per technician lowers readiness."""
    example["operational_context"].update(open_ticket_count=1, technicians_available=4)
    light = trained_service.recommend(_request(example))
    example["operational_context"].update(open_ticket_count=12, technicians_available=1)
    result = trained_service.reevaluate(_request(example), T0, _previous(light))
    # LightGBM, or NGBoost where LightGBM cannot load: both use the workload features
    assert result.recommendation.repair_prediction.model_used in {"lightgbm_quantile", "ngboost"}
    assert result.change_summary.probability_ready_delta < 0


def test_booking_change_is_reflected(service, example):
    first = service.recommend(_request(example))
    example["booking"]["attendees"] = 55  # ROOM_C (45 seats) no longer fits
    result = service.reevaluate(_request(example), T0, _previous(first))
    s = result.change_summary
    assert "ROOM_C" in s.rooms_no_longer_feasible
    assert any("capacity 45 < 55 attendees" in r for r in s.reasons)


def test_minimal_previous_payload_is_enough(service, example):
    first = service.recommend(_request(example))
    minimal = PreviousRecommendation.model_validate(
        {
            "recommendation_id": first.recommendation_id,
            "recommended_action": {"action": "RESCHEDULE"},
        }
    )
    result = service.reevaluate(_request(example), T0, minimal)
    s = result.change_summary
    assert s.action_changed is True and s.probability_ready_previous is None
    assert s.rooms_no_longer_feasible == []


def test_reevaluation_is_deterministic(service, example):
    first = service.recommend(_request(example))
    a = service.reevaluate(_request(example), datetime(2026, 9, 24, 12), _previous(first))
    b = service.reevaluate(_request(example), datetime(2026, 9, 24, 12), _previous(first))
    dump = lambda r: r.model_dump(exclude={"recommendation": {"generated_at"}})  # noqa: E731
    assert dump(a) == dump(b)
