"""Synthetic data: reproducibility, labelling and schema validity."""

from __future__ import annotations

import json

import pandas as pd
import pytest

from recommendation_engine.data.synthetic import (
    CATEGORY_PROFILES,
    DATA_SOURCE_LABEL,
    SAMPLE_BOOKINGS,
    SAMPLE_FACILITIES,
    example_files,
    facilities_with_busy_intervals,
    generate_demo_tickets,
    generate_historical_tickets,
)
from recommendation_engine.schemas import Booking, Facility, FaultTicket, RecommendationRequest


@pytest.fixture(scope="module")
def history() -> pd.DataFrame:
    return generate_historical_tickets(n=2000, seed=42)


def test_generation_is_deterministic(history):
    pd.testing.assert_frame_equal(history, generate_historical_tickets(n=2000, seed=42))
    assert not history.equals(generate_historical_tickets(n=2000, seed=7))


def test_committed_csv_matches_generator(history, config):
    committed = pd.read_csv(
        config.training_data_file, dtype={"ticket_id": str}, keep_default_na=False
    )
    regenerated = history.astype(str).reset_index(drop=True)
    pd.testing.assert_frame_equal(committed.astype(str), regenerated)


def test_every_row_is_labelled_synthetic(history):
    assert set(history["data_source"]) == {DATA_SOURCE_LABEL}


def test_history_shape_and_values(history):
    assert len(history) == 2000
    assert set(history["category"]) == set(CATEGORY_PROFILES)
    assert (history["repair_hours"] > 0).all()
    assert history["severity"].between(1, 5).all()
    assert set(history["observed"]) == {0, 1}
    censored = 1 - history["observed"].mean()
    assert 0.02 < censored < 0.15
    assert history["created_at"].is_monotonic_increasing


def test_demo_tickets_validate_against_schema():
    tickets = generate_demo_tickets(40, seed=42)
    assert len(tickets) == 40
    for t in tickets:
        FaultTicket.model_validate(t)


def test_bookings_and_facilities_validate():
    for b in SAMPLE_BOOKINGS:
        Booking.model_validate(b)
    for f in facilities_with_busy_intervals(SAMPLE_FACILITIES, SAMPLE_BOOKINGS):
        Facility.model_validate(f)


def test_busy_intervals_exclude_the_evaluated_booking():
    facilities = facilities_with_busy_intervals(SAMPLE_FACILITIES, SAMPLE_BOOKINGS, "B001")
    room_a = next(f for f in facilities if f["room_id"] == "ROOM_A")
    assert {"start": "2026-09-24T14:00:00", "end": "2026-09-24T16:00:00"} not in room_a[
        "busy_intervals"
    ]
    assert len(room_a["busy_intervals"]) == 2  # B002 and B014 remain


def test_example_files_are_valid_and_committed(config):
    files = example_files()
    RecommendationRequest.model_validate(files["sample_request.json"])
    for name, payload in files.items():
        assert json.loads((config.examples_dir / name).read_text()) == payload


def test_committed_demo_files_are_labelled(config):
    for name in ("demo_tickets.json", "bookings.json"):
        data = json.loads((config.sample_data_dir / name).read_text())
        assert data["data_source"] == DATA_SOURCE_LABEL
        assert "SYNTHETIC" in data["disclaimer"]
