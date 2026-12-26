"""Business-rule validation that needs the evaluation time or the configuration.

Pure structural checks (types, ranges, end > start, room match) live on the schemas. Checks here
depend on "now" or on configured mappings, so they run when a request is evaluated.
"""

from __future__ import annotations

from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from recommendation_engine.schemas.booking import Booking
from recommendation_engine.schemas.common import ErrorCode, ImportanceSource, is_aware
from recommendation_engine.schemas.recommendation import RecommendationRequest


class EngineValidationError(ValueError):
    """A request that is well-formed but cannot be evaluated. Mapped to HTTP 400."""

    def __init__(self, code: ErrorCode, message: str, details: Mapping[str, Any] | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = dict(details or {})


def hours_between(start: datetime, end: datetime) -> float:
    """Signed hours from ``start`` to ``end``."""
    return (end - start).total_seconds() / 3600.0


def resolve_evaluation_time(
    request: RecommendationRequest,
    override: datetime | None = None,
    *,
    now: datetime | None = None,
) -> datetime:
    """Choose the logical 'now' for an evaluation.

    Precedence: ``override`` (e.g. re-evaluation ``current_time``) >
    ``operational_context.evaluation_time`` > the clock (``now`` or the system clock).
    The result always follows the request's timezone convention (naive local vs aware UTC).
    """
    aware = request.timezone_aware
    candidate = override or request.operational_context.evaluation_time
    if candidate is None:
        clock = datetime.now(UTC) if aware else datetime.now()
        candidate = now if now is not None else clock
    if is_aware(candidate) != aware:
        raise EngineValidationError(
            ErrorCode.MIXED_TIMEZONES,
            "evaluation time and request timestamps must use the same timezone convention.",
        )
    return candidate.astimezone(UTC) if aware else candidate


def validate_timing(
    request: RecommendationRequest,
    evaluation_time: datetime,
    *,
    booking_horizon_hours: float,
) -> list[str]:
    """Reject impossible timelines; return warnings for unusual but valid ones."""
    ticket, booking = request.ticket, request.booking
    if ticket.created_at > evaluation_time:
        raise EngineValidationError(
            ErrorCode.TICKET_IN_FUTURE,
            "ticket.created_at is after the evaluation time.",
            {
                "created_at": ticket.created_at.isoformat(),
                "evaluation_time": evaluation_time.isoformat(),
            },
        )
    if booking.end_time <= evaluation_time:
        raise EngineValidationError(
            ErrorCode.BOOKING_ALREADY_ENDED,
            "booking has already ended at the evaluation time; nothing to decide.",
            {
                "end_time": booking.end_time.isoformat(),
                "evaluation_time": evaluation_time.isoformat(),
            },
        )

    warnings: list[str] = []
    hours_until = hours_between(evaluation_time, booking.start_time)
    if hours_until <= 0:
        warnings.append(
            "The booking has already started; waiting for the repair cannot help this booking."
        )
    elif hours_until > booking_horizon_hours:
        warnings.append(
            f"The booking starts in {hours_until:.1f} h, beyond the {booking_horizon_hours:.0f} h "
            "decision horizon; consider re-evaluating closer to the booking."
        )
    return warnings


def resolve_importance(
    booking: Booking, event_importance: Mapping[str, int]
) -> tuple[int, ImportanceSource]:
    """Explicit ``booking.importance`` wins; otherwise map ``event_type`` via config."""
    if booking.importance is not None:
        return booking.importance, ImportanceSource.PROVIDED
    if booking.event_type in event_importance:
        return event_importance[booking.event_type], ImportanceSource.EVENT_TYPE_MAPPING
    raise EngineValidationError(
        ErrorCode.UNKNOWN_EVENT_TYPE,
        f"event_type {booking.event_type!r} has no configured importance; supply "
        "booking.importance explicitly or add the event type to [event_importance].",
        {"known_event_types": sorted(event_importance)},
    )
