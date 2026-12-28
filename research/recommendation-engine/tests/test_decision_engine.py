"""Expected-cost decision engine.

The readiness probability is injected directly (no model), which demonstrates that the decision
layer depends only on the RepairTimePrediction contract.
"""

from __future__ import annotations

from datetime import datetime

import pytest

from recommendation_engine.decision.decision_engine import (
    DecisionContext,
    ExpectedCostDecisionEngine,
)
from recommendation_engine.rooms.candidate_finder import HardConstraintCandidateFinder
from recommendation_engine.schemas import ActionType, RecommendationRequest, RecommendationStatus

A = ActionType
EVAL = datetime(2026, 9, 24, 10, 0)


@pytest.fixture
def engine(config):
    return ExpectedCostDecisionEngine(config)


def decide(engine, request_dict, p, *, evaluation_time=EVAL, category=None, **pred):
    from conftest import make_prediction

    req = RecommendationRequest.model_validate(request_dict)
    candidates = HardConstraintCandidateFinder().find(
        req.booking, req.facilities, req.ticket.room_id
    )
    importance = req.booking.importance or 2
    ctx = DecisionContext(
        ticket=req.ticket,
        booking=req.booking,
        importance=importance,
        prediction=make_prediction(p, **pred),
        candidates=candidates,
        evaluation_time=evaluation_time,
        fault_category=category,
    )
    return engine.decide(ctx)


def costs_by_label(decision):
    return {(a.action, a.room_id): a.expected_cost for a in decision.ranked}


def test_spec_example_costs_and_ranking(engine, sample_request_dict):
    # ROOM_A floor 1 (affected), ROOM_B floor 2, capacity 60; importance 4, 40 attendees
    d = decide(engine, sample_request_dict, 0.61)
    c = costs_by_label(d)
    reloc_b = 1 + 0.8 + 2 / 3 + 0.5
    fallback = 0.8 * (reloc_b + 1.5 + 5.0) + 0.2 * 120.0
    assert c[(A.RELOCATE, "ROOM_B")] == pytest.approx(reloc_b)
    assert c[(A.REPAIR, None)] == pytest.approx(0.39 * fallback)
    assert c[(A.RESCHEDULE, None)] == pytest.approx(20.0)
    assert [a.action for a in d.ranked] == [A.RELOCATE, A.REPAIR, A.RESCHEDULE]
    assert d.recommended.room_id == "ROOM_B"
    assert d.status == RecommendationStatus.SUCCESS
    assert d.break_even_probability == pytest.approx(1 - reloc_b / fallback)


def test_lowest_expected_cost_is_selected(engine, example_request_dict):
    d = decide(engine, example_request_dict, 0.5)
    assert d.recommended.expected_cost == min(a.expected_cost for a in d.ranked)
    costs = [a.expected_cost for a in d.ranked]
    assert costs == sorted(costs)


def test_infeasible_rooms_never_selected_or_listed(engine, example_request_dict):
    d = decide(engine, example_request_dict, 0.0)
    rooms = {a.room_id for a in d.ranked if a.action == A.RELOCATE}
    assert rooms == {"ROOM_B", "ROOM_C"}  # ROOM_D (30 seats) would be cheaper but is excluded


def test_all_alternatives_exposed(engine, example_request_dict):
    d = decide(engine, example_request_dict, 0.5)
    labels = {(a.action, a.room_id) for a in d.ranked}
    assert labels == {
        (A.RELOCATE, "ROOM_B"),
        (A.RELOCATE, "ROOM_C"),
        (A.REPAIR, None),
        (A.RESCHEDULE, None),
    }
    assert [i.action for i in d.infeasible] == [A.PROCEED_DEGRADED]


def test_repair_selected_when_readiness_is_high(engine, sample_request_dict):
    d = decide(engine, sample_request_dict, 0.99)
    assert d.recommended.action == A.REPAIR
    assert d.recommended.expected_cost < d.ranked[1].expected_cost


def test_reschedule_selected_without_rooms_and_low_readiness(engine, sample_request_dict):
    sample_request_dict["facilities"] = []
    d = decide(engine, sample_request_dict, 0.2)
    assert d.status == RecommendationStatus.NO_ALTERNATIVE_ROOM
    assert d.recommended.action == A.RESCHEDULE
    # no room -> fallback = C_fail = 120 -> repair = 0.8 * 120 = 96
    assert costs_by_label(d)[(A.REPAIR, None)] == pytest.approx(96.0)
    assert any(i.action == A.RELOCATE for i in d.infeasible)


def test_no_alternative_room_still_returns_repair_option(engine, sample_request_dict):
    sample_request_dict["facilities"] = []
    d = decide(engine, sample_request_dict, 0.95)
    assert d.status == RecommendationStatus.NO_ALTERNATIVE_ROOM
    assert d.recommended.action == A.REPAIR  # 0.05 * 120 = 6 < 20


def _lighting(request_dict, severity=2, required=("PROJECTOR", "WHITEBOARD")):
    request_dict["ticket"].update(category="LIGHTING", subcategory="FLICKERING", severity=severity)
    request_dict["booking"]["required_equipment"] = list(required)
    request_dict["facilities"] = []
    return request_dict


def test_degraded_operation_allowed_and_selected_when_cheapest(engine, sample_request_dict):
    d = decide(engine, _lighting(sample_request_dict), 0.3)
    c = costs_by_label(d)
    # (1 - 0.3) * 0.15 * 120 = 12.6 < reschedule 20 < repair 0.7 * 120 = 84
    assert c[(A.PROCEED_DEGRADED, None)] == pytest.approx(12.6)
    assert d.recommended.action == A.PROCEED_DEGRADED


def test_degraded_blocked_when_fault_disables_required_equipment(engine, sample_request_dict):
    d = decide(engine, sample_request_dict, 0.3)  # PROJECTOR fault, projector required
    reason = next(i.reason for i in d.infeasible if i.action == A.PROCEED_DEGRADED)
    assert "disables PROJECTOR" in reason
    assert all(a.action != A.PROCEED_DEGRADED for a in d.ranked)


def test_projector_fault_allows_degraded_if_projector_not_required(engine, sample_request_dict):
    sample_request_dict["booking"]["required_equipment"] = ["WHITEBOARD"]
    d = decide(engine, sample_request_dict, 0.3)
    assert any(a.action == A.PROCEED_DEGRADED for a in d.ranked)


def test_degraded_blocked_above_max_severity(engine, sample_request_dict):
    d = decide(engine, _lighting(sample_request_dict, severity=4), 0.3)
    reason = next(i.reason for i in d.infeasible if i.action == A.PROCEED_DEGRADED)
    assert "Severity 4 exceeds the maximum (3)" in reason


def test_degraded_never_allowed_for_power_faults(engine, sample_request_dict):
    sample_request_dict["ticket"].update(category="POWER", severity=1)
    sample_request_dict["booking"]["required_equipment"] = []
    d = decide(engine, sample_request_dict, 0.3)
    assert any("not permitted for POWER" in i.reason for i in d.infeasible)


def test_degraded_not_allowed_when_category_unknown(engine, sample_request_dict):
    sample_request_dict["ticket"]["category"] = None
    d = decide(engine, sample_request_dict, 0.3)
    assert any("category is unknown" in i.reason for i in d.infeasible)


def test_classifier_category_is_used_for_rules(engine, sample_request_dict):
    sample_request_dict["ticket"]["category"] = None
    sample_request_dict["ticket"]["severity"] = 2
    d = decide(engine, sample_request_dict, 0.3, category="LIGHTING")
    assert any(a.action == A.PROCEED_DEGRADED for a in d.ranked)


def test_resolved_ticket_means_repair_costs_nothing(engine, sample_request_dict):
    sample_request_dict["ticket"]["status"] = "RESOLVED"
    d = decide(engine, sample_request_dict, 0.2)  # prediction ignored: observed fact wins
    assert d.status == RecommendationStatus.REPAIR_RESOLVED
    assert d.recommended.action == A.REPAIR and d.recommended.expected_cost == 0.0
    assert d.break_even_probability is None


def test_short_notice_penalty_applies_close_to_booking(engine, sample_request_dict):
    far = costs_by_label(decide(engine, sample_request_dict, 0.5))
    near = costs_by_label(
        decide(engine, sample_request_dict, 0.5, evaluation_time=datetime(2026, 9, 24, 13, 30))
    )
    assert near[(A.RELOCATE, "ROOM_B")] - far[(A.RELOCATE, "ROOM_B")] == pytest.approx(1.5)


def test_unknown_floor_warns_and_uses_zero(engine, sample_request_dict):
    sample_request_dict["facilities"] = [sample_request_dict["facilities"][1]]  # drop ROOM_A
    d = decide(engine, sample_request_dict, 0.5)
    assert costs_by_label(d)[(A.RELOCATE, "ROOM_B")] == pytest.approx(1 + 0.8 + 2 / 3)
    assert any("affected room's floor is unknown" in w for w in d.warnings)


def test_cost_breakdowns_sum_to_expected_cost(engine, example_request_dict):
    d = decide(engine, example_request_dict, 0.5)
    for action in d.ranked:
        if action.action in (A.RELOCATE, A.RESCHEDULE):
            assert sum(action.cost_breakdown.values()) == pytest.approx(action.expected_cost)
    repair = next(a for a in d.ranked if a.action == A.REPAIR)
    b = repair.cost_breakdown
    assert b["probability_not_ready"] * b["fallback_cost"] == pytest.approx(repair.expected_cost)


def test_decisions_are_deterministic(engine, example_request_dict):
    assert decide(engine, example_request_dict, 0.42) == decide(engine, example_request_dict, 0.42)


def test_changing_q_changes_repair_cost(config, sample_request_dict):
    fallback_cfg = config.costs.fallback.model_copy(update={"emergency_success_probability": 0.0})
    cfg = config.model_copy(
        update={"costs": config.costs.model_copy(update={"fallback": fallback_cfg})}
    )
    d = decide(ExpectedCostDecisionEngine(cfg), sample_request_dict, 0.5)
    assert costs_by_label(d)[(A.REPAIR, None)] == pytest.approx(0.5 * 120.0)
