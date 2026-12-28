"""Expected-cost decision engine.

Scores every action (:mod:`~recommendation_engine.decision.action_scorer`), ranks them
deterministically and reports the status. It recommends; it never executes anything.

The interface types are re-exported here for a stable import path.
"""

from __future__ import annotations

from recommendation_engine.config import EngineConfig
from recommendation_engine.decision.action_scorer import ActionScorer
from recommendation_engine.decision.base import (
    ActionEvaluation,
    Decision,
    DecisionContext,
    DecisionEngine,
    rank_actions,
)
from recommendation_engine.schemas.common import RecommendationStatus
from recommendation_engine.utils.logging import get_logger, log_event

__all__ = [
    "ActionEvaluation",
    "Decision",
    "DecisionContext",
    "DecisionEngine",
    "ExpectedCostDecisionEngine",
    "rank_actions",
]

logger = get_logger(__name__)


class ExpectedCostDecisionEngine(DecisionEngine):
    """Selects the feasible action with the lowest expected disruption cost."""

    def __init__(self, config: EngineConfig):
        self.config = config
        self.scorer = ActionScorer(config)

    def decide(self, context: DecisionContext) -> Decision:
        scoring = self.scorer.score(context)
        ranked = rank_actions(scoring.evaluations, self.config.decision.tie_break_order)
        if context.repair_resolved:
            status = RecommendationStatus.REPAIR_RESOLVED
        elif not context.candidates.has_alternatives:
            status = RecommendationStatus.NO_ALTERNATIVE_ROOM
        else:
            status = RecommendationStatus.SUCCESS

        log_event(
            logger,
            "decision_made",
            status=status.value,
            probability_ready=context.effective_probability_ready,
            feasible_rooms=context.candidates.feasible_ids,
            action_costs=[
                f"{a.action.value}{'@' + a.room_id if a.room_id else ''}={a.expected_cost:.4f}"
                for a in ranked
            ],
            selected=ranked[0].action.value,
            selected_room=ranked[0].room_id or "-",
        )
        return Decision(
            status=status,
            ranked=ranked,
            infeasible=scoring.infeasible,
            break_even_probability=scoring.break_even_probability,
            warnings=scoring.warnings,
        )
