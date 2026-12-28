"""Facility (room) schemas and candidate-room outputs."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import Field, field_validator, model_validator

from recommendation_engine.schemas.common import (
    ErrorCode,
    FacilityStatus,
    OutputModel,
    RejectionReason,
    StrictModel,
    Timestamp,
    custom_error,
    normalize_token,
    normalize_token_list,
)


class TimeInterval(StrictModel):
    """Half-open interval ``[start, end)``."""

    start: Timestamp
    end: Timestamp

    @model_validator(mode="after")
    def _check_order(self) -> TimeInterval:
        if self.end <= self.start:
            raise custom_error(ErrorCode.VALIDATION_ERROR, "interval end must be after start.")
        return self

    def overlaps(self, start: datetime, end: datetime) -> bool:
        return self.start < end and start < self.end


class Facility(StrictModel):
    """A room that may host the booking (the affected room may also be listed)."""

    room_id: str = Field(min_length=1, max_length=64)
    capacity: int = Field(ge=1, le=10_000)
    floor: int | None = Field(default=None, ge=-10, le=200)
    equipment: list[str] = Field(default_factory=list, max_length=100)
    status: FacilityStatus = FacilityStatus.ACTIVE
    available: bool = Field(
        default=True,
        description="Coarse availability flag supplied by the caller.",
    )
    busy_intervals: list[TimeInterval] = Field(
        default_factory=list,
        max_length=500,
        description="Existing reservations. A room is unavailable if any overlaps the booking.",
    )
    distance_m: float | None = Field(
        default=None, ge=0, description="Walking distance from the affected room, if known."
    )
    building: str | None = Field(default=None, max_length=64)

    @field_validator("equipment", mode="after")
    @classmethod
    def _normalise_equipment(cls, value: list[str]) -> list[str]:
        return normalize_token_list(value)

    @field_validator("status", mode="before")
    @classmethod
    def _normalise_status(cls, value: Any) -> Any:
        return normalize_token(value) if isinstance(value, str) else value


class RejectedRoom(OutputModel):
    """A room excluded by a hard constraint, with every reason that applied."""

    room_id: str
    reasons: list[RejectionReason]
    details: list[str] = Field(default_factory=list)


class CandidateRoomsSummary(OutputModel):
    feasible: list[str]
    rejected: list[RejectedRoom]
