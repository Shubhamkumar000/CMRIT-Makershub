"""Shared enums, base models and field types used by every schema module."""

from __future__ import annotations

import re
from collections.abc import Iterable
from datetime import UTC, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict
from pydantic_core import PydanticCustomError


class StrictModel(BaseModel):
    """Base for request payloads.

    Unknown fields are rejected so that a typo such as ``required_equipments`` fails loudly
    instead of silently dropping a constraint and changing the recommendation.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, protected_namespaces=())


class OutputModel(BaseModel):
    """Base for engine outputs (responses, predictions)."""

    model_config = ConfigDict(extra="forbid", protected_namespaces=())


class LenientModel(BaseModel):
    """Base for payloads the caller may echo back with extra fields (e.g. a previous response)."""

    model_config = ConfigDict(extra="ignore", protected_namespaces=())


class ActionType(StrEnum):
    REPAIR = "REPAIR"
    RELOCATE = "RELOCATE"
    RESCHEDULE = "RESCHEDULE"
    PROCEED_DEGRADED = "PROCEED_DEGRADED"


class RecommendationStatus(StrEnum):
    SUCCESS = "SUCCESS"
    NO_ALTERNATIVE_ROOM = "NO_ALTERNATIVE_ROOM"
    REPAIR_RESOLVED = "REPAIR_RESOLVED"


class TicketStatus(StrEnum):
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    RESOLVED = "RESOLVED"


class FacilityStatus(StrEnum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    MAINTENANCE = "MAINTENANCE"


class AdminAction(StrEnum):
    ACCEPT = "ACCEPT"
    REJECT = "REJECT"
    MODIFY = "MODIFY"


class CategorySource(StrEnum):
    PROVIDED = "PROVIDED"
    CLASSIFIER = "CLASSIFIER"
    UNKNOWN = "UNKNOWN"


class ImportanceSource(StrEnum):
    PROVIDED = "PROVIDED"
    EVENT_TYPE_MAPPING = "EVENT_TYPE_MAPPING"


class RejectionReason(StrEnum):
    AFFECTED_ROOM = "AFFECTED_ROOM"
    INACTIVE = "INACTIVE"
    UNAVAILABLE = "UNAVAILABLE"
    BUSY_DURING_BOOKING = "BUSY_DURING_BOOKING"
    INSUFFICIENT_CAPACITY = "INSUFFICIENT_CAPACITY"
    MISSING_EQUIPMENT = "MISSING_EQUIPMENT"


class ErrorCode(StrEnum):
    VALIDATION_ERROR = "VALIDATION_ERROR"
    INVALID_BOOKING_TIME = "INVALID_BOOKING_TIME"
    BOOKING_ALREADY_ENDED = "BOOKING_ALREADY_ENDED"
    TICKET_IN_FUTURE = "TICKET_IN_FUTURE"
    ROOM_MISMATCH = "ROOM_MISMATCH"
    DUPLICATE_ROOM = "DUPLICATE_ROOM"
    MIXED_TIMEZONES = "MIXED_TIMEZONES"
    UNKNOWN_EVENT_TYPE = "UNKNOWN_EVENT_TYPE"
    MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE"
    INTERNAL_ERROR = "INTERNAL_ERROR"


def custom_error(code: ErrorCode, message: str) -> PydanticCustomError:
    """Validation error whose ``type`` is the lower-case :class:`ErrorCode`.

    The API layer maps the type back to the error code, so specific failures (e.g. an
    end time before the start time) surface as ``INVALID_BOOKING_TIME`` rather than a
    generic validation error.
    """
    return PydanticCustomError(code.value.lower(), message)


# --------------------------------------------------------------------------- tokens

_TOKEN_SEPARATORS = re.compile(r"[\s\-]+")


def normalize_token(value: str) -> str:
    """Canonical form for categorical codes: ``"Investor pitch"`` -> ``"INVESTOR_PITCH"``."""
    return _TOKEN_SEPARATORS.sub("_", value.strip()).upper()


def normalize_token_list(values: Iterable[str]) -> list[str]:
    """Normalise, de-duplicate and sort (sorted for deterministic output)."""
    return sorted({normalize_token(v) for v in values if v and v.strip()})


# --------------------------------------------------------------------------- time


def _to_utc_if_aware(value: datetime) -> datetime:
    """Aware timestamps are converted to UTC; naive ones are left as facility-local time."""
    if value.tzinfo is not None and value.utcoffset() is not None:
        return value.astimezone(UTC)
    return value


Timestamp = Annotated[datetime, AfterValidator(_to_utc_if_aware)]
"""ISO-8601 timestamp.

Convention (decision D5): naive timestamps are facility-local time; timezone-aware timestamps
are converted to UTC. A single request must not mix the two.
"""


def is_aware(value: datetime) -> bool:
    return value.tzinfo is not None and value.utcoffset() is not None


def check_consistent_timezones(values: Iterable[datetime]) -> bool | None:
    """Return ``True`` if all aware, ``False`` if all naive, ``None`` if empty.

    Raises a ``mixed_timezones`` validation error if naive and aware timestamps are mixed.
    """
    kinds = {is_aware(v) for v in values}
    if len(kinds) > 1:
        raise custom_error(
            ErrorCode.MIXED_TIMEZONES,
            "Timestamps mix timezone-aware and naive values. Use one convention per request.",
        )
    return kinds.pop() if kinds else None
