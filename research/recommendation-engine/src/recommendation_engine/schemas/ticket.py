"""Fault ticket schema."""

from __future__ import annotations

from typing import Any

from pydantic import Field, field_validator

from recommendation_engine.schemas.common import (
    StrictModel,
    TicketStatus,
    Timestamp,
    normalize_token,
)

_MISSING_CATEGORY_TOKENS = {"", "UNKNOWN", "NONE", "NULL", "N/A"}


class FaultTicket(StrictModel):
    """A fault reported against a room."""

    ticket_id: str = Field(min_length=1, max_length=64)
    category: str | None = Field(
        default=None,
        max_length=64,
        description=(
            "Fault category code, e.g. PROJECTOR. Optional: if missing, the auxiliary "
            "description classifier (M7) may infer it; the response reports the source."
        ),
    )
    subcategory: str | None = Field(default=None, max_length=64)
    severity: int = Field(ge=1, le=5, description="1 = cosmetic ... 5 = room unusable.")
    priority: int = Field(ge=1, le=5, description="1 = most urgent ... 5 = least urgent.")
    description: str = Field(default="", max_length=2000)
    room_id: str = Field(min_length=1, max_length=64)
    created_at: Timestamp = Field(description="When the fault was reported (repair clock start).")
    status: TicketStatus = Field(
        default=TicketStatus.OPEN,
        description="Current repair status. RESOLVED means the room is ready (p = 1).",
    )

    @field_validator("category", "subcategory", mode="before")
    @classmethod
    def _normalise_code(cls, value: Any) -> Any:
        if value is None or not isinstance(value, str):
            return value
        token = normalize_token(value)
        return None if token in _MISSING_CATEGORY_TOKENS else token

    @field_validator("status", mode="before")
    @classmethod
    def _normalise_status(cls, value: Any) -> Any:
        return normalize_token(value) if isinstance(value, str) else value
