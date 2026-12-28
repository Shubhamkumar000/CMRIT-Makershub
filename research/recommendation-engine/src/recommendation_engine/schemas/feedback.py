"""Human-in-the-loop feedback on a recommendation (optional; no database required)."""

from __future__ import annotations

from pydantic import Field

from recommendation_engine.schemas.common import (
    ActionType,
    AdminAction,
    OutputModel,
    StrictModel,
    Timestamp,
)


class RecommendationFeedback(StrictModel):
    """What the administrator did with a recommendation, and what actually happened."""

    recommendation_id: str = Field(min_length=1, max_length=64)
    selected_action: ActionType
    selected_room_id: str | None = Field(default=None, max_length=64)
    admin_action: AdminAction
    actual_outcome: str | None = Field(default=None, max_length=2000)
    actual_repair_hours: float | None = Field(
        default=None, ge=0, description="Observed repair duration, useful for recalibration."
    )
    timestamp: Timestamp


class FeedbackAck(OutputModel):
    status: str = "RECORDED"
    recommendation_id: str
    stored: bool = Field(description="False when feedback storage is disabled in config.")
