"""Booking schema."""

from __future__ import annotations

from typing import Any

from pydantic import Field, field_validator, model_validator

from recommendation_engine.schemas.common import (
    ErrorCode,
    StrictModel,
    Timestamp,
    custom_error,
    normalize_token,
    normalize_token_list,
)


class Booking(StrictModel):
    """The upcoming booking in the affected room."""

    booking_id: str = Field(min_length=1, max_length=64)
    room_id: str = Field(min_length=1, max_length=64)
    start_time: Timestamp
    end_time: Timestamp
    event_type: str = Field(min_length=1, max_length=64, description="e.g. INVESTOR_PITCH.")
    importance: int | None = Field(
        default=None,
        ge=1,
        le=5,
        description="Explicit importance. If omitted, it is looked up from event_type in config.",
    )
    attendees: int = Field(ge=1, le=10_000)
    required_equipment: list[str] = Field(default_factory=list, max_length=50)

    @field_validator("event_type", mode="before")
    @classmethod
    def _normalise_event_type(cls, value: Any) -> Any:
        return normalize_token(value) if isinstance(value, str) else value

    @field_validator("required_equipment", mode="after")
    @classmethod
    def _normalise_equipment(cls, value: list[str]) -> list[str]:
        return normalize_token_list(value)

    @model_validator(mode="after")
    def _check_times(self) -> Booking:
        if self.end_time <= self.start_time:
            raise custom_error(
                ErrorCode.INVALID_BOOKING_TIME, "booking.end_time must be after booking.start_time."
            )
        return self

    @property
    def duration_hours(self) -> float:
        return (self.end_time - self.start_time).total_seconds() / 3600.0
