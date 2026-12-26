"""End-to-end: ticket -> prediction -> candidate rooms -> costs -> ranking -> recommendation
-> explanation, through the real service with the M1 baseline on the synthetic data."""

from __future__ import annotations

import re

import pytest

from recommendation_engine.demo import format_report, run_demo_set
from recommendation_engine.schemas import (
    ActionType,
    ErrorCode,
    RecommendationRequest,
    RecommendationStatus,
)
from recommendation_engine.utils.validation import EngineValidationError

FORBIDDEN_PHRASES = ("AI recommends", "the AI", "artificial intelligence", "I recommend")


@pytest.fixture(scope="module")
def response(service, example_request_dict):
    return service.recommend(RecommendationRequest.model_validate(example_request_dict))


def test_full_pipeline(response):
    # prediction
    pred = response.repair_prediction
    assert pred.model_requested == "lightgbm_quantile"
    assert pred.model_used == "per_category_baseline" and pred.fallback_used is True
    assert 0.0 < pred.probability_ready < 1.0
    assert pred.hours_until_booking == 4.0 and pred.elapsed_repair_hours == 1.0
    # candidate rooms
    assert response.candidate_rooms.feasible == ["ROOM_B", "ROOM_C"]
    assert {r.room_id for r in response.candidate_rooms.rejected} >= {"ROOM_A", "ROOM_D", "ROOM_E"}
    # costs + ranking
    costs = [a.expected_cost for a in response.alternatives]
    assert costs == sorted(costs)
    assert response.recommended_action == response.alternatives[0]
    assert response.recommended_action.action == ActionType.RELOCATE
    assert response.recommended_action.room_id == "ROOM_C"  # same floor, tighter fit than ROOM_B
    assert response.recommended_action.expected_cost == pytest.approx(
        1 + 0.8 + 2 * 5 / 45, abs=1e-4
    )
    # status / metadata
    assert response.status == RecommendationStatus.SUCCESS
    assert response.requires_human_approval is True
    assert re.fullmatch(r"REC-[0-9a-f]{12}", response.recommendation_id)
    assert response.booking_importance == 4


def test_explanation_is_built_from_computed_values(response):
    text = response.explanation
    p = response.repair_prediction.probability_ready
    assert f"{p:.0%}" in text
    assert "ROOM_B, ROOM_C" in text
    assert f"({response.recommended_action.expected_cost:.2f})" in text
    assert f"{response.break_even_probability:.0%}" in text
    assert "fallback from lightgbm_quantile" in text
    assert "no action has been taken" in text
    for phrase in FORBIDDEN_PHRASES:
        assert phrase.lower() not in text.lower()


def test_identical_inputs_give_identical_recommendations(service, example_request_dict):
    request = RecommendationRequest.model_validate(example_request_dict)
    a = service.recommend(request).model_dump(exclude={"generated_at"})
    b = service.recommend(request).model_dump(exclude={"generated_at"})
    assert a == b


def test_recommendation_id_changes_with_inputs(service, example_request_dict, response):
    example = dict(example_request_dict)
    example["operational_context"] = {
        **example["operational_context"],
        "evaluation_time": "2026-09-24T11:00:00",
    }
    other = service.recommend(RecommendationRequest.model_validate(example))
    assert other.recommendation_id != response.recommendation_id


def test_later_evaluation_lowers_readiness_and_can_flip_to_reschedule(
    service, example_request_dict
):
    example = dict(example_request_dict)
    example["facilities"] = []
    early = service.recommend(RecommendationRequest.model_validate(example))
    example["operational_context"] = {
        **example["operational_context"],
        "evaluation_time": "2026-09-24T13:50:00",
    }
    late = service.recommend(RecommendationRequest.model_validate(example))
    assert late.repair_prediction.probability_ready < early.repair_prediction.probability_ready
    assert late.status == RecommendationStatus.NO_ALTERNATIVE_ROOM
    assert late.recommended_action.action == ActionType.RESCHEDULE


def test_missing_category_is_reported(service, sample_request_dict):
    sample_request_dict["ticket"]["category"] = None
    resp = service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    assert resp.ticket_category.category_source == "UNKNOWN"
    assert any("category is missing" in w for w in resp.warnings)


def test_unknown_event_type_without_importance_is_an_error(service, sample_request_dict):
    sample_request_dict["booking"].update(event_type="GALA_DINNER", importance=None)
    with pytest.raises(EngineValidationError) as exc:
        service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    assert exc.value.code == ErrorCode.UNKNOWN_EVENT_TYPE


def test_next_reevaluation_never_after_booking_start(service, sample_request_dict):
    sample_request_dict["operational_context"]["evaluation_time"] = "2026-09-24T13:50:00"
    resp = service.recommend(RecommendationRequest.model_validate(sample_request_dict))
    assert resp.next_reevaluation_at.isoformat() == "2026-09-24T14:00:00"


def test_costs_rounded_for_display(response, config):
    for action in response.alternatives:
        assert action.expected_cost == round(action.expected_cost, config.decision.cost_decimals)


def test_demo_report_and_demo_set(service, config, response):
    report = format_report(response)
    assert "RELOCATE -> ROOM_C" in report and "RANKED OPTIONS" in report
    table = run_demo_set(service, config)
    assert "SYNTHETIC" in table
    assert len(table.splitlines()) > 20
