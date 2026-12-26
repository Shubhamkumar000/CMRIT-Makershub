"""Training-data validation, cleaning and the temporal split."""

from __future__ import annotations

import pandas as pd
import pytest

from recommendation_engine.data.loader import (
    DataValidationError,
    clean_tickets,
    load_historical_tickets,
    temporal_split,
)


@pytest.fixture(scope="module")
def cleaned(config):
    df, report = load_historical_tickets(config.training_data_file)
    return df, report


def _row(**overrides):
    row = dict(
        ticket_id="X1",
        created_at="2026-01-01T10:00",
        category="projector",
        subcategory="lamp failure",
        severity=3,
        priority=2,
        description="lamp",
        room_id="ROOM_A",
        open_ticket_count=3,
        technicians_available=2,
        repair_hours=1.5,
        observed=1,
    )
    row.update(overrides)
    return row


def test_committed_data_loads_cleanly(cleaned):
    df, report = cleaned
    assert report.rows_in == report.rows_out == len(df) == 2000
    assert report.dropped == {}
    assert pd.api.types.is_datetime64_any_dtype(df["created_at"])


def test_missing_columns_rejected():
    with pytest.raises(DataValidationError, match="repair_hours"):
        clean_tickets(pd.DataFrame([_row()]).drop(columns=["repair_hours"]))


def test_bad_rows_dropped_and_counted():
    df = pd.DataFrame(
        [
            _row(ticket_id="ok"),
            _row(ticket_id="neg", repair_hours=-1),
            _row(ticket_id="nan", repair_hours=None),
            _row(ticket_id="date", created_at="not a date"),
            _row(ticket_id="sev", severity=9),
            _row(ticket_id="obs", observed=2),
            _row(ticket_id="ok"),  # duplicate id
        ]
    )
    out, report = clean_tickets(df)
    assert list(out["ticket_id"]) == ["ok"]
    assert report.dropped == {
        "missing_or_nonpositive_repair_hours": 2,
        "missing_or_invalid_created_at": 1,
        "severity_out_of_range": 1,
        "invalid_observed_flag": 1,
        "duplicate_ticket_id": 1,
    }


def test_codes_normalised_and_missing_category_marked_unknown():
    out, _ = clean_tickets(pd.DataFrame([_row(), _row(ticket_id="X2", category=None)]))
    assert list(out["category"]) == ["PROJECTOR", "UNKNOWN"]
    assert out.loc[0, "subcategory"] == "LAMP_FAILURE"


def test_temporal_split_fractions_and_order(cleaned, config):
    df, _ = cleaned
    split = temporal_split(df, config.split)
    assert (len(split.train), len(split.calibration), len(split.test)) == (1200, 300, 500)
    assert split.train["created_at"].max() <= split.calibration["created_at"].min()
    assert split.calibration["created_at"].max() <= split.test["created_at"].min()
    ids = [set(p["ticket_id"]) for p in (split.train, split.calibration, split.test)]
    assert not (ids[0] & ids[1] or ids[0] & ids[2] or ids[1] & ids[2])


def test_temporal_split_ignores_input_order(cleaned, config):
    df, _ = cleaned
    shuffled = df.sample(frac=1.0, random_state=0)
    a, b = temporal_split(df, config.split), temporal_split(shuffled, config.split)
    pd.testing.assert_frame_equal(a.test, b.test)


def test_split_needs_enough_rows(config):
    out, _ = clean_tickets(pd.DataFrame([_row(ticket_id=str(i)) for i in range(3)]))
    with pytest.raises(DataValidationError, match="not enough rows"):
        temporal_split(out, config.split)


def test_split_summary(cleaned, config):
    summary = temporal_split(cleaned[0], config.split).summary()
    assert summary["train"]["rows"] == 1200
    assert summary["test"]["observed"] + summary["test"]["censored"] == 500
