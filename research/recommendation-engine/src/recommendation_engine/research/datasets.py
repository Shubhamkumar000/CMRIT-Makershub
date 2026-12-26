"""Loaders that turn the public datasets into one row per ticket with creation-time features.

Every loader returns a :class:`TicketDataset`: a DataFrame sorted by ``created_at`` with the
columns ``ticket_id``, ``created_at``, ``repair_hours`` (realised duration), ``observed``
(1 = duration fully known) plus the feature columns named in ``categorical`` / ``numeric``.

Only information available when the ticket is opened is used as a feature. Fields recorded later
(resolution, reassignment and reopen counts, SLA outcome, closure codes, labour actually spent)
are excluded to prevent leakage.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd


@dataclass
class TicketDataset:
    name: str
    frame: pd.DataFrame
    categorical: list[str]
    numeric: list[str]
    text_column: str | None = None
    label_column: str | None = None
    notes: dict[str, object] = field(default_factory=dict)

    @property
    def feature_columns(self) -> list[str]:
        return [*self.categorical, *self.numeric]


# =========================================================================== shared helpers


def calendar_features(created: pd.Series) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "hour_of_day": created.dt.hour.astype(float),
            "day_of_week": created.dt.dayofweek.astype(float),
            "is_weekend": (created.dt.dayofweek >= 5).astype(float),
        },
        index=created.index,
    )


def open_workload(created: pd.Series, resolved: pd.Series) -> np.ndarray:
    """Backlog at each creation time: tickets opened earlier and not yet resolved.

    Counted only over tickets whose resolution time is recorded (a never-resolved ticket would
    otherwise stay "open" forever and inflate the backlog). Uses only resolutions strictly before
    the creation instant, i.e. information known at ticket creation.
    """
    known = resolved.notna()
    opened = np.sort(created[known].to_numpy(dtype="datetime64[ns]"))
    res = np.sort(resolved[known].to_numpy(dtype="datetime64[ns]"))
    t = created.to_numpy(dtype="datetime64[ns]")
    return (np.searchsorted(opened, t, "left") - np.searchsorted(res, t, "left")).astype(float)


def recent_arrivals(created: pd.Series, window_hours: float = 24.0) -> np.ndarray:
    """Number of tickets opened in the ``window_hours`` before each creation time."""
    opened = np.sort(created.to_numpy(dtype="datetime64[ns]"))
    t = created.to_numpy(dtype="datetime64[ns]")
    window = np.timedelta64(int(window_hours * 3600), "s")
    return (
        np.searchsorted(opened, t, "left") - np.searchsorted(opened, t - window, "left")
    ).astype(float)


def group_rare_levels(
    train: pd.DataFrame, frames: list[pd.DataFrame], columns: list[str], min_count: int
) -> None:
    """Map levels seen fewer than ``min_count`` times IN TRAINING to "OTHER" (in place)."""
    for col in columns:
        counts = train[col].value_counts()
        keep = set(counts[counts >= min_count].index)
        for frame in frames:
            frame[col] = frame[col].where(frame[col].isin(keep), "OTHER")


# =========================================================================== D1


D1_CATEGORICAL = [
    "category",
    "subcategory",
    "u_symptom",
    "contact_type",
    "location",
    "assignment_group",
]
D1_NUMERIC = [
    "impact",
    "urgency",
    "priority",
    "hour_of_day",
    "day_of_week",
    "is_weekend",
    "open_workload",
    "arrivals_24h",
]
D1_EXCLUDED_AS_LEAKAGE = [
    "incident_state (later states)",
    "reassignment_count",
    "reopen_count",
    "sys_mod_count",
    "made_sla",
    "assigned_to (later)",
    "knowledge",
    "u_priority_confirmation",
    "problem_id",
    "rfc",
    "vendor",
    "caused_by",
    "closed_code",
    "resolved_by",
    "resolved_at",
    "closed_at",
]


def _leading_int(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series.astype(str).str.extract(r"^(\d+)")[0], errors="coerce")


def load_d1(path: Path) -> TicketDataset:
    """UCI Incident Management Process Enriched Event Log (do Amaral et al., 2018).

    One row per incident, using its FIRST logged event (lowest ``sys_mod_count``) as the
    creation-time snapshot; the duration is ``resolved_at - opened_at`` of the final record.
    """
    raw = pd.read_csv(path, na_values=["?"], low_memory=False)
    raw = raw.sort_values(["number", "sys_mod_count", "sys_updated_at"], kind="mergesort")
    first = raw.groupby("number", sort=False).first()
    last = raw.groupby("number", sort=False).last()

    fmt = "%d/%m/%Y %H:%M"
    created = pd.to_datetime(first["opened_at"], format=fmt, errors="coerce")
    resolved = pd.to_datetime(last["resolved_at"], format=fmt, errors="coerce")
    hours = (resolved - created).dt.total_seconds() / 3600.0

    frame = pd.DataFrame(
        {
            "ticket_id": first.index.astype(str),
            "created_at": created.to_numpy(),
            "resolved_at": resolved.to_numpy(),
            "repair_hours": hours.to_numpy(),
        }
    )
    for col in D1_CATEGORICAL:
        frame[col] = first[col].fillna("MISSING").astype(str).to_numpy()
    for col in ("impact", "urgency", "priority"):
        frame[col] = _leading_int(first[col]).to_numpy()
    frame = frame.join(calendar_features(frame["created_at"]))
    frame["open_workload"] = open_workload(frame["created_at"], frame["resolved_at"])
    frame["arrivals_24h"] = recent_arrivals(frame["created_at"], 24.0)

    n_total = len(frame)
    missing = frame["created_at"].isna() | frame["repair_hours"].isna()
    nonpositive = ~missing & (frame["repair_hours"] <= 0)
    frame = frame[~missing & ~nonpositive].copy()
    frame["observed"] = 1
    frame = frame.sort_values(["created_at", "ticket_id"], kind="mergesort").reset_index(drop=True)

    return TicketDataset(
        name="D1",
        frame=frame,
        categorical=list(D1_CATEGORICAL),
        numeric=list(D1_NUMERIC),
        notes={
            "source": "UCI Incident Management Process Enriched Event Log (doi:10.24432/C57S4H)",
            "events": int(len(raw)),
            "incidents": int(n_total),
            "dropped_missing_resolution_or_open": int(missing.sum()),
            "dropped_nonpositive_duration": int(nonpositive.sum()),
            "kept": int(len(frame)),
            "creation_snapshot": "first logged event per incident (lowest sys_mod_count)",
            "duration": "resolved_at (final record) - opened_at, hours",
            "excluded_as_post_creation_information": D1_EXCLUDED_AS_LEAKAGE,
            "date_range": [str(frame["created_at"].min()), str(frame["created_at"].max())],
        },
    )


# =========================================================================== D2


D2_UNIVERSITIES_WITH_CLOCK_TIMES = (1, 9, 10)
D2_MAX_HOURS = 365 * 24.0
D2_CATEGORICAL = [
    "category",
    "subsystem",
    "component",
    "priority_code",
    "building_type",
    "university",
]
D2_NUMERIC = [
    "building_size",
    "built_year",
    "hour_of_day",
    "day_of_week",
    "is_weekend",
    "open_workload",
    "arrivals_24h",
]


def load_d2(
    path: Path, universities: tuple[int, ...] = D2_UNIVERSITIES_WITH_CLOCK_TIMES
) -> TicketDataset:
    """FMUCD university work orders (Pampana et al., 2024): unplanned maintenance (UPM) only.

    Restricted to universities whose WOStartDate AND WOEndDate carry a time of day, so that
    durations are measured in hours rather than whole days. WOStartDate is treated as the request
    time and WOEndDate - WOStartDate as the repair (work-order) duration. Work orders open longer
    than one year are treated as administratively stale and removed (count reported). Labour
    hours and costs are recorded after completion and are excluded as features.
    """
    cols = [
        "UniversityID",
        "BuildingID",
        "Type",
        "Size",
        "BuiltYear",
        "SystemDescription",
        "SubsystemDescription",
        "ComponentDescription",
        "WOID",
        "WODescription",
        "WOPriority",
        "WOStartDate",
        "WOEndDate",
        "PPM/UPM",
    ]
    raw = pd.read_csv(path, usecols=cols, low_memory=False)
    n_all = len(raw)
    raw = raw[(raw["PPM/UPM"] == "UPM") & raw["UniversityID"].isin(universities)].copy()
    n_upm = len(raw)
    created = pd.to_datetime(raw["WOStartDate"], errors="coerce")
    ended = pd.to_datetime(raw["WOEndDate"], errors="coerce")
    hours = (ended - created).dt.total_seconds() / 3600.0

    frame = pd.DataFrame(
        {
            "ticket_id": raw["UniversityID"].astype(str) + ":" + raw["WOID"].astype(str),
            "created_at": created.to_numpy(),
            "resolved_at": ended.to_numpy(),
            "repair_hours": hours.to_numpy(),
            "university": "U" + raw["UniversityID"].astype(str).to_numpy(),
            "category": raw["SystemDescription"].fillna("MISSING").astype(str).to_numpy(),
            "subsystem": raw["SubsystemDescription"].fillna("MISSING").astype(str).to_numpy(),
            "component": raw["ComponentDescription"].fillna("MISSING").astype(str).to_numpy(),
            "priority_code": (
                "U" + raw["UniversityID"].astype(str) + ":" + raw["WOPriority"].astype(str)
            ).to_numpy(),
            "building_type": raw["Type"].fillna("MISSING").astype(str).to_numpy(),
            "building_size": pd.to_numeric(raw["Size"], errors="coerce").to_numpy(),
            "built_year": pd.to_numeric(raw["BuiltYear"], errors="coerce").to_numpy(),
            "description": raw["WODescription"].fillna("").astype(str).to_numpy(),
        }
    )
    frame = frame.join(calendar_features(frame["created_at"]))
    frame["open_workload"] = np.nan
    frame["arrivals_24h"] = np.nan
    for _, idx in frame.groupby("university").groups.items():
        sub = frame.loc[idx]
        frame.loc[idx, "open_workload"] = open_workload(sub["created_at"], sub["resolved_at"])
        frame.loc[idx, "arrivals_24h"] = recent_arrivals(sub["created_at"], 24.0)

    missing = frame["created_at"].isna() | frame["repair_hours"].isna()
    nonpositive = ~missing & (frame["repair_hours"] <= 0)
    stale = ~missing & ~nonpositive & (frame["repair_hours"] > D2_MAX_HOURS)
    frame = frame[~missing & ~nonpositive & ~stale].copy()
    frame["observed"] = 1
    frame = frame.sort_values(["created_at", "ticket_id"], kind="mergesort").reset_index(drop=True)
    per_uni = frame.groupby("university").agg(
        n=("ticket_id", "size"),
        start=("created_at", "min"),
        end=("created_at", "max"),
        median_hours=("repair_hours", "median"),
    )
    return TicketDataset(
        name="D2",
        frame=frame,
        categorical=list(D2_CATEGORICAL),
        numeric=list(D2_NUMERIC),
        text_column="description",
        label_column="category",
        notes={
            "source": "FMUCD, Pampana et al. (2024), Mendeley Data doi:10.17632/cb8d2nsjss.1",
            "work_orders_all_universities": int(n_all),
            "upm_in_selected_universities": int(n_upm),
            "selected_universities": [f"U{u}" for u in universities],
            "selection_reason": "start and end timestamps carry a time of day (hour resolution)",
            "dropped_missing_timestamps": int(missing.sum()),
            "dropped_nonpositive_duration": int(nonpositive.sum()),
            "dropped_stale_over_365_days": int(stale.sum()),
            "kept": int(len(frame)),
            "duration": "WOEndDate - WOStartDate (work-order lifecycle), hours",
            "per_university": {
                k: {
                    "n": int(v["n"]),
                    "from": str(v["start"]),
                    "to": str(v["end"]),
                    "median_hours": float(v["median_hours"]),
                }
                for k, v in per_uni.iterrows()
            },
            "excluded_as_post_creation_information": [
                "WOEndDate",
                "WODuration",
                "LaborHours",
                "LaborCost",
                "MaterialCost",
                "OtherCost",
                "TotalCost",
                "weather on the request day",
            ],
        },
    )
