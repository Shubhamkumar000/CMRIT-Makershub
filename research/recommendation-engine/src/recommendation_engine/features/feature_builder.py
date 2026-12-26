"""Feature builder: ticket + operational context -> :class:`FeatureVector`.

The same function builds features for live requests and for training rows, so there is no
train/serve skew. Only information available when the ticket was created is used.
"""

from __future__ import annotations

import math
from datetime import datetime
from zoneinfo import ZoneInfo

import pandas as pd

from recommendation_engine.schemas.common import is_aware
from recommendation_engine.schemas.features import UNKNOWN_CATEGORY, FeatureVector
from recommendation_engine.schemas.recommendation import OperationalContext
from recommendation_engine.schemas.ticket import FaultTicket


def _local(ts: datetime, zone: ZoneInfo | None) -> datetime:
    """Calendar features use facility-local time (naive timestamps already are local)."""
    if is_aware(ts) and zone is not None:
        return ts.astimezone(zone)
    return ts


def _optional_number(value: object) -> float | None:
    if value is None:
        return None
    number = float(value)  # type: ignore[arg-type]
    return None if math.isnan(number) else number


def workload_ratio(open_tickets: float | None, technicians: float | None) -> float | None:
    """``open_tickets / max(technicians, 1)``; ``None`` if either input is unknown."""
    if open_tickets is None or technicians is None:
        return None
    return open_tickets / max(technicians, 1.0)


def compute_features(
    *,
    created_at: datetime,
    severity: int,
    priority: int,
    category: str | None,
    subcategory: str | None,
    open_ticket_count: float | None,
    technicians_available: float | None,
    description: str = "",
    zone: ZoneInfo | None = None,
) -> FeatureVector:
    local = _local(created_at, zone)
    open_tickets = _optional_number(open_ticket_count)
    technicians = _optional_number(technicians_available)
    return FeatureVector(
        category=category or UNKNOWN_CATEGORY,
        subcategory=subcategory or UNKNOWN_CATEGORY,
        severity=int(severity),
        priority=int(priority),
        hour_of_day=local.hour,
        day_of_week=local.weekday(),
        is_weekend=int(local.weekday() >= 5),
        open_ticket_count=open_tickets,
        technicians_available=technicians,
        workload_ratio=workload_ratio(open_tickets, technicians),
        description=description,
    )


def build_features(
    ticket: FaultTicket,
    context: OperationalContext,
    *,
    category: str | None = None,
    zone: ZoneInfo | None = None,
) -> FeatureVector:
    """Features for a live request.

    ``category`` overrides ``ticket.category`` (used when the auxiliary classifier filled in a
    missing category). Workload values describe the current operational state as supplied.
    """
    return compute_features(
        created_at=ticket.created_at,
        severity=ticket.severity,
        priority=ticket.priority,
        category=category if category is not None else ticket.category,
        subcategory=ticket.subcategory,
        open_ticket_count=context.open_ticket_count,
        technicians_available=context.technicians_available,
        description=ticket.description,
        zone=zone,
    )


def build_feature_frame(df: pd.DataFrame, columns: list[str] | None = None) -> pd.DataFrame:
    """Features for cleaned historical tickets (one row per ticket), via the live code path."""
    records = [
        compute_features(
            created_at=row.created_at.to_pydatetime(),
            severity=row.severity,
            priority=row.priority,
            category=row.category,
            subcategory=row.subcategory,
            open_ticket_count=row.open_ticket_count,
            technicians_available=row.technicians_available,
            description=row.description,
        ).to_record(columns)
        for row in df.itertuples(index=False)
    ]
    return pd.DataFrame.from_records(records, columns=columns)
