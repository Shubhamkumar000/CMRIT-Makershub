"""Request and response contracts for ``POST /recommendations`` and re-evaluation."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from recommendation_engine.schemas.booking import Booking
from recommendation_engine.schemas.common import (
    ActionType,
    CategorySource,
    ErrorCode,
    ImportanceSource,
    LenientModel,
    OutputModel,
    RecommendationStatus,
    StrictModel,
    Timestamp,
    check_consistent_timezones,
    custom_error,
)
from recommendation_engine.schemas.facility import CandidateRoomsSummary, Facility
from recommendation_engine.schemas.prediction import RepairTimePrediction
from recommendation_engine.schemas.ticket import FaultTicket

# =========================================================================== request


class OperationalContext(StrictModel):
    """Operational state at evaluation time. All fields optional."""

    open_ticket_count: int | None = Field(default=None, ge=0)
    technicians_available: int | None = Field(default=None, ge=0)
    evaluation_time: Timestamp | None = Field(
        default=None,
        description="Logical 'now'. Defaults to the server clock; pass it for reproducibility.",
    )


class RecommendationRequest(StrictModel):
    ticket: FaultTicket
    booking: Booking
    facilities: list[Facility] = Field(
        default_factory=list,
        max_length=500,
        description="Candidate rooms. May include the affected room (used for its floor).",
    )
    operational_context: OperationalContext = Field(default_factory=OperationalContext)

    @model_validator(mode="after")
    def _check_consistency(self) -> RecommendationRequest:
        if self.booking.room_id != self.ticket.room_id:
            raise custom_error(
                ErrorCode.ROOM_MISMATCH,
                f"booking.room_id ({self.booking.room_id}) does not match the faulted room "
                f"ticket.room_id ({self.ticket.room_id}).",
            )
        seen: set[str] = set()
        for facility in self.facilities:
            if facility.room_id in seen:
                raise custom_error(
                    ErrorCode.DUPLICATE_ROOM, f"facility {facility.room_id} is listed twice."
                )
            seen.add(facility.room_id)
        check_consistent_timezones(self.timestamps())
        return self

    def timestamps(self) -> list[datetime]:
        values = [self.ticket.created_at, self.booking.start_time, self.booking.end_time]
        for facility in self.facilities:
            for interval in facility.busy_intervals:
                values.extend((interval.start, interval.end))
        if self.operational_context.evaluation_time is not None:
            values.append(self.operational_context.evaluation_time)
        return values

    @property
    def timezone_aware(self) -> bool:
        return bool(check_consistent_timezones(self.timestamps()))

    @property
    def affected_room_id(self) -> str:
        return self.ticket.room_id


# =========================================================================== response


class ScoredAction(OutputModel):
    """One feasible action with its expected disruption cost."""

    rank: int = Field(ge=1)
    action: ActionType
    room_id: str | None = Field(default=None, description="Target room (RELOCATE only).")
    expected_cost: float = Field(ge=0)
    cost_breakdown: dict[str, float] = Field(
        default_factory=dict, description="Named terms of the cost formula, for auditability."
    )
    reason: str


class InfeasibleAction(OutputModel):
    """An action that was considered and excluded, with the reason."""

    action: ActionType
    room_id: str | None = None
    reason: str


class TicketCategoryInfo(OutputModel):
    category_used: str
    category_source: CategorySource
    classifier_confidence: float | None = Field(default=None, ge=0, le=1)


class RecommendationResponse(OutputModel):
    """Stable, integration-facing recommendation. The engine never executes the action."""

    recommendation_id: str
    status: RecommendationStatus
    requires_human_approval: Literal[True] = True
    engine_version: str
    config_version: str
    config_fingerprint: str
    evaluated_at: datetime = Field(description="Logical time the recommendation refers to.")
    generated_at: datetime = Field(description="Wall-clock time the response was produced.")

    ticket_id: str
    booking_id: str
    affected_room_id: str

    recommended_action: ScoredAction
    alternatives: list[ScoredAction] = Field(
        description="All feasible actions ranked by expected cost (rank 1 = recommended)."
    )
    infeasible_actions: list[InfeasibleAction] = Field(default_factory=list)

    repair_prediction: RepairTimePrediction
    break_even_probability: float | None = Field(
        default=None,
        ge=0,
        le=1,
        description="Readiness probability above which waiting for the repair would be cheapest.",
    )
    candidate_rooms: CandidateRoomsSummary
    ticket_category: TicketCategoryInfo
    booking_importance: int = Field(ge=1)
    importance_source: ImportanceSource

    explanation: str
    warnings: list[str] = Field(default_factory=list)
    next_reevaluation_at: datetime

    @model_validator(mode="after")
    def _check_ranking(self) -> RecommendationResponse:
        if not self.alternatives:
            raise ValueError("alternatives must contain at least the recommended action")
        if [a.rank for a in self.alternatives] != list(range(1, len(self.alternatives) + 1)):
            raise ValueError("alternatives must be ranked 1..n in order")
        if self.alternatives[0] != self.recommended_action:
            raise ValueError("recommended_action must equal alternatives[0]")
        return self


# =========================================================================== re-evaluation


class PreviousAction(LenientModel):
    action: ActionType
    room_id: str | None = None
    expected_cost: float | None = None


class PreviousPrediction(LenientModel):
    probability_ready: float | None = Field(default=None, ge=0, le=1)


class PreviousCandidates(LenientModel):
    feasible: list[str] = Field(default_factory=list)


class PreviousRecommendation(LenientModel):
    """The earlier recommendation being re-evaluated.

    Extra fields are ignored, so the caller can echo back the full previous response or send
    only these fields.
    """

    recommendation_id: str
    evaluated_at: Timestamp | None = None
    recommended_action: PreviousAction
    repair_prediction: PreviousPrediction | None = None
    candidate_rooms: PreviousCandidates | None = None


class ReevaluationRequest(StrictModel):
    request: RecommendationRequest = Field(description="The CURRENT state (not the old one).")
    current_time: Timestamp = Field(
        description="Logical 'now'; overrides request.operational_context.evaluation_time."
    )
    previous_recommendation: PreviousRecommendation | None = None

    @model_validator(mode="after")
    def _check_timezone(self) -> ReevaluationRequest:
        stamps = [*self.request.timestamps(), self.current_time]
        if self.previous_recommendation and self.previous_recommendation.evaluated_at:
            stamps.append(self.previous_recommendation.evaluated_at)
        check_consistent_timezones(stamps)
        return self


class ChangeSummary(OutputModel):
    action_changed: bool
    previous_action: ActionType
    new_action: ActionType
    previous_room_id: str | None = None
    new_room_id: str | None = None
    probability_ready_previous: float | None = None
    probability_ready_current: float
    probability_ready_delta: float | None = None
    rooms_no_longer_feasible: list[str] = Field(default_factory=list)
    rooms_newly_feasible: list[str] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)


class ReevaluationResponse(OutputModel):
    recommendation: RecommendationResponse
    previous_recommendation_id: str | None = None
    change_summary: ChangeSummary | None = None


# =========================================================================== errors


class ErrorBody(OutputModel):
    code: ErrorCode
    message: str
    details: list[dict[str, object]] = Field(default_factory=list)


class ErrorResponse(OutputModel):
    status: Literal["ERROR"] = "ERROR"
    error: ErrorBody
