"""Decision-layer and candidate-room interfaces, and deterministic ranking."""

from __future__ import annotations

import itertools
from datetime import datetime

import pytest

from recommendation_engine.decision.decision_engine import (
    ActionEvaluation,
    Decision,
    DecisionContext,
    DecisionEngine,
    rank_actions,
)
from recommendation_engine.rooms.candidate_finder import CandidateFinder, CandidateResult
from recommendation_engine.schemas import (
    ActionType,
    RecommendationRequest,
    RecommendationStatus,
    RejectedRoom,
    RejectionReason,
    RepairTimePrediction,
    ScoredAction,
)

A = ActionType


def _eval(action, cost, room=None) -> ActionEvaluation:
    return ActionEvaluation(action=action, expected_cost=cost, reason="r", room_id=room)


def test_rank_by_expected_cost(config):
    ranked = rank_actions(
        [_eval(A.RESCHEDULE, 20.0), _eval(A.REPAIR, 12.31), _eval(A.RELOCATE, 2.97, "ROOM_B")],
        config.decision.tie_break_order,
    )
    assert [a.action for a in ranked] == [A.RELOCATE, A.REPAIR, A.RESCHEDULE]
    assert [a.rank for a in ranked] == [1, 2, 3]
    assert ranked[0].room_id == "ROOM_B"


def test_equal_costs_use_configured_tie_break(config):
    ranked = rank_actions(
        [_eval(A.RESCHEDULE, 5.0), _eval(A.RELOCATE, 5.0, "R1"), _eval(A.REPAIR, 5.0)],
        config.decision.tie_break_order,
    )
    assert [a.action for a in ranked] == [A.REPAIR, A.RELOCATE, A.RESCHEDULE]


def test_floating_point_noise_counts_as_tie(config):
    ranked = rank_actions(
        [_eval(A.RELOCATE, 0.1 + 0.2, "R1"), _eval(A.REPAIR, 0.3)],
        config.decision.tie_break_order,
    )
    assert ranked[0].action == A.REPAIR


def test_relocation_ties_broken_by_room_id(config):
    ranked = rank_actions(
        [_eval(A.RELOCATE, 3.0, "ROOM_C"), _eval(A.RELOCATE, 3.0, "ROOM_B")],
        config.decision.tie_break_order,
    )
    assert [a.room_id for a in ranked] == ["ROOM_B", "ROOM_C"]


def test_ranking_independent_of_input_order(config):
    items = [
        _eval(A.RESCHEDULE, 20.0),
        _eval(A.REPAIR, 3.0),
        _eval(A.RELOCATE, 3.0, "ROOM_B"),
        _eval(A.RELOCATE, 3.0, "ROOM_A2"),
        _eval(A.PROCEED_DEGRADED, 7.5),
    ]
    results = {
        tuple(a.model_dump_json() for a in rank_actions(p, config.decision.tie_break_order))
        for p in itertools.permutations(items)
    }
    assert len(results) == 1
    (only,) = results
    rooms = [ScoredAction.model_validate_json(a).room_id for a in only]
    assert rooms[:3] == [None, "ROOM_A2", "ROOM_B"]


@pytest.mark.parametrize("cost", [float("nan"), float("inf"), -0.01])
def test_invalid_costs_rejected(config, cost):
    with pytest.raises(ValueError, match="invalid expected cost"):
        rank_actions([_eval(A.REPAIR, cost)], config.decision.tie_break_order)


def test_decision_requires_an_action_and_exposes_recommendation(config):
    with pytest.raises(ValueError):
        Decision(status=RecommendationStatus.SUCCESS, ranked=())
    ranked = rank_actions(
        [_eval(A.REPAIR, 4.0), _eval(A.RESCHEDULE, 8.0)], config.decision.tie_break_order
    )
    decision = Decision(status=RecommendationStatus.SUCCESS, ranked=ranked)
    assert decision.recommended.action == A.REPAIR


def test_abstract_interfaces_cannot_be_instantiated():
    for cls in (DecisionEngine, CandidateFinder):
        with pytest.raises(TypeError):
            cls()  # type: ignore[abstract]


def test_candidate_result_summary():
    result = CandidateResult(
        feasible=(),
        rejected=(RejectedRoom(room_id="ROOM_D", reasons=[RejectionReason.INSUFFICIENT_CAPACITY]),),
    )
    assert result.has_alternatives is False
    summary = result.summary()
    assert summary.feasible == []
    assert summary.rejected[0].reasons == [RejectionReason.INSUFFICIENT_CAPACITY]


def test_minimal_engine_satisfies_contract(sample_request_dict, config):
    """A trivial engine proves the interface is implementable with plain data only."""

    class AlwaysReschedule(DecisionEngine):
        def decide(self, context: DecisionContext) -> Decision:
            return Decision(
                status=RecommendationStatus.SUCCESS,
                ranked=rank_actions([_eval(A.RESCHEDULE, 1.0)], config.decision.tie_break_order),
            )

    req = RecommendationRequest.model_validate(sample_request_dict)
    prediction = RepairTimePrediction(
        model_requested="per_category_baseline",
        model_used="per_category_baseline",
        fallback_used=False,
        calibrated=False,
        quantiles={"q10": 0.5, "q50": 1.5, "q90": 4.0},
        median_hours=1.5,
        lower_bound_hours=0.5,
        upper_bound_hours=4.0,
        interval_level=0.8,
        probability_ready=0.7,
        hours_until_booking=4.0,
        elapsed_repair_hours=1.0,
        conditioned_on_elapsed=True,
    )
    ctx = DecisionContext(
        ticket=req.ticket,
        booking=req.booking,
        importance=4,
        prediction=prediction,
        candidates=CandidateResult(feasible=tuple(req.facilities[1:]), rejected=()),
        evaluation_time=datetime(2026, 9, 24, 10),
    )
    assert ctx.hours_until_booking == 4.0
    assert AlwaysReschedule().decide(ctx).recommended.action == A.RESCHEDULE
