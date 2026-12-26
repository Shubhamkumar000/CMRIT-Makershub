"""Feature builder: calendar/workload features and train/serve consistency."""

from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pandas as pd

from recommendation_engine.data.loader import clean_tickets
from recommendation_engine.features.feature_builder import (
    build_feature_frame,
    build_features,
    workload_ratio,
)
from recommendation_engine.schemas import FaultTicket, OperationalContext


def _ticket(**overrides) -> FaultTicket:
    data = dict(
        ticket_id="T1",
        category="PROJECTOR",
        subcategory="LAMP_FAILURE",
        severity=3,
        priority=2,
        description="Projector lamp has blown",
        room_id="ROOM_A",
        created_at="2026-09-26T19:30:00",  # Saturday evening
    )
    data.update(overrides)
    return FaultTicket.model_validate(data)


def test_calendar_and_workload_features():
    fv = build_features(_ticket(), OperationalContext(open_ticket_count=6, technicians_available=3))
    assert (fv.hour_of_day, fv.day_of_week, fv.is_weekend) == (19, 5, 1)
    assert fv.workload_ratio == 2.0
    assert fv.category == "PROJECTOR" and fv.subcategory == "LAMP_FAILURE"


def test_missing_values_stay_missing():
    fv = build_features(_ticket(category=None, subcategory=None), OperationalContext())
    assert fv.category == fv.subcategory == "UNKNOWN"
    assert fv.open_ticket_count is None and fv.workload_ratio is None


def test_zero_technicians_does_not_divide_by_zero():
    assert workload_ratio(4, 0) == 4.0
    assert workload_ratio(None, 2) is None


def test_category_override_used():
    fv = build_features(_ticket(category=None), OperationalContext(), category="AUDIO")
    assert fv.category == "AUDIO"


def test_aware_timestamps_use_facility_timezone():
    ticket = _ticket(created_at="2026-09-24T09:00:00+00:00")
    kolkata = build_features(ticket, OperationalContext(), zone=ZoneInfo("Asia/Kolkata"))
    utc = build_features(ticket, OperationalContext(), zone=ZoneInfo("UTC"))
    assert ticket.created_at == datetime(2026, 9, 24, 9, tzinfo=UTC)
    assert (kolkata.hour_of_day, utc.hour_of_day) == (14, 9)


def test_training_frame_equals_live_features():
    """The same ticket must produce identical features in training and at request time."""
    raw = pd.DataFrame(
        [
            dict(
                ticket_id="H1",
                created_at="2026-09-26T19:30",
                category="PROJECTOR",
                subcategory="LAMP_FAILURE",
                severity=3,
                priority=2,
                description="Projector lamp has blown",
                room_id="ROOM_A",
                open_ticket_count=6,
                technicians_available=3,
                repair_hours=2.0,
                observed=1,
            )
        ]
    )
    cleaned, _ = clean_tickets(raw)
    frame = build_feature_frame(cleaned)
    live = build_features(
        _ticket(), OperationalContext(open_ticket_count=6, technicians_available=3)
    )
    assert frame.iloc[0].to_dict() == live.to_record()


def test_feature_frame_column_selection():
    raw = pd.DataFrame(
        [
            dict(
                ticket_id="H1",
                created_at="2026-09-24T10:00",
                category="HVAC",
                subcategory="NOISE",
                severity=2,
                priority=3,
                description="",
                room_id="R",
                open_ticket_count=None,
                technicians_available=2,
                repair_hours=1.0,
                observed=1,
            )
        ]
    )
    cleaned, _ = clean_tickets(raw)
    frame = build_feature_frame(cleaned, ["category", "open_ticket_count", "workload_ratio"])
    assert list(frame.columns) == ["category", "open_ticket_count", "workload_ratio"]
    assert pd.isna(frame.loc[0, "open_ticket_count"]) and pd.isna(frame.loc[0, "workload_ratio"])
