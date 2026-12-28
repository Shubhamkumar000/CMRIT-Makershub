"""Decision-layer types, interface and deterministic ranking.

The decision layer consumes a :class:`RepairTimePrediction` (plain data) and never imports any
prediction model. It answers: "given the repair-time uncertainty and the operational state, which
action has the lowest expected disruption cost?"
"""

from __future__ import annotations

import math
from abc import ABC, abstractmethod
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime

from recommendation_engine.rooms.candidate_finder import CandidateResult
from recommendation_engine.schemas.booking import Booking
from recommendation_engine.schemas.common import ActionType, RecommendationStatus, TicketStatus
from recommendation_engine.schemas.prediction import RepairTimePrediction
from recommendation_engine.schemas.recommendation import InfeasibleAction, ScoredAction
from recommendation_engine.schemas.ticket import FaultTicket

# Costs equal to this many decimal places are treated as ties (then tie-break order applies).
# Avoids platform-dependent ordering from floating-point noise.
_TIE_DECIMALS = 12


@dataclass(frozen=True)
class DecisionContext:
    """Everything the decision layer may use. Note: no model objects."""

    ticket: FaultTicket
    booking: Booking
    importance: int
    prediction: RepairTimePrediction
    candidates: CandidateResult
    evaluation_time: datetime
    fault_category: str | None = None
    """Category used for rules; set when the auxiliary classifier filled a missing category."""

    @property
    def hours_until_booking(self) -> float:
        return (self.booking.start_time - self.evaluation_time).total_seconds() / 3600.0

    @property
    def category(self) -> str | None:
        return self.fault_category if self.fault_category is not None else self.ticket.category

    @property
    def repair_resolved(self) -> bool:
        return self.ticket.status == TicketStatus.RESOLVED

    @property
    def effective_probability_ready(self) -> float:
        """Observed fact beats prediction: a RESOLVED ticket means the room is ready (p = 1)."""
        return 1.0 if self.repair_resolved else self.prediction.probability_ready


@dataclass(frozen=True)
class ActionEvaluation:
    """An unranked, feasible action with its expected cost."""

    action: ActionType
    expected_cost: float
    reason: str
    room_id: str | None = None
    cost_breakdown: Mapping[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class Decision:
    status: RecommendationStatus
    ranked: tuple[ScoredAction, ...]
    infeasible: tuple[InfeasibleAction, ...] = ()
    break_even_probability: float | None = None
    warnings: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if not self.ranked:
            raise ValueError("a decision needs at least one feasible action")

    @property
    def recommended(self) -> ScoredAction:
        return self.ranked[0]


def rank_actions(
    evaluations: Iterable[ActionEvaluation], tie_break_order: Sequence[ActionType]
) -> tuple[ScoredAction, ...]:
    """Sort by expected cost (ascending), then configured action priority, then room id."""
    priority = {action: i for i, action in enumerate(tie_break_order)}
    items = list(evaluations)
    for item in items:
        if not math.isfinite(item.expected_cost) or item.expected_cost < 0:
            raise ValueError(f"invalid expected cost {item.expected_cost} for {item.action}")
        if item.action not in priority:
            raise ValueError(f"action {item.action} missing from tie_break_order")
    items.sort(
        key=lambda e: (round(e.expected_cost, _TIE_DECIMALS), priority[e.action], e.room_id or "")
    )
    return tuple(
        ScoredAction(
            rank=i,
            action=e.action,
            room_id=e.room_id,
            expected_cost=e.expected_cost,
            cost_breakdown=dict(e.cost_breakdown),
            reason=e.reason,
        )
        for i, e in enumerate(items, start=1)
    )


class DecisionEngine(ABC):
    """Chooses among REPAIR / RELOCATE / RESCHEDULE / PROCEED_DEGRADED. Never executes."""

    @abstractmethod
    def decide(self, context: DecisionContext) -> Decision:
        """Score every action, exclude infeasible ones with reasons, and rank the rest."""
