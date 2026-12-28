"""Historical repair-ticket loading, validation, cleaning and temporal splitting."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from recommendation_engine.config import SplitConfig
from recommendation_engine.schemas.common import normalize_token
from recommendation_engine.schemas.features import UNKNOWN_CATEGORY
from recommendation_engine.utils.logging import get_logger, log_event

logger = get_logger(__name__)

REQUIRED_COLUMNS: tuple[str, ...] = (
    "ticket_id",
    "created_at",
    "category",
    "subcategory",
    "severity",
    "priority",
    "description",
    "room_id",
    "open_ticket_count",
    "technicians_available",
    "repair_hours",
    "observed",
)


class DataValidationError(ValueError):
    """The training data cannot be used as-is (e.g. required columns missing)."""


@dataclass
class CleaningReport:
    rows_in: int
    rows_out: int = 0
    dropped: dict[str, int] = field(default_factory=dict)

    def drop(self, reason: str, count: int) -> None:
        if count:
            self.dropped[reason] = self.dropped.get(reason, 0) + int(count)


def validate_columns(df: pd.DataFrame) -> None:
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise DataValidationError(f"training data is missing required columns: {missing}")


def clean_tickets(df: pd.DataFrame) -> tuple[pd.DataFrame, CleaningReport]:
    """Coerce types, normalise codes and drop unusable rows (every drop is counted)."""
    validate_columns(df)
    report = CleaningReport(rows_in=len(df))
    out = df.copy()

    out["created_at"] = pd.to_datetime(out["created_at"], errors="coerce")
    for col in ("severity", "priority", "open_ticket_count", "technicians_available"):
        out[col] = pd.to_numeric(out[col], errors="coerce")
    out["repair_hours"] = pd.to_numeric(out["repair_hours"], errors="coerce")
    out["observed"] = pd.to_numeric(out["observed"], errors="coerce")

    checks = {
        "missing_or_invalid_created_at": out["created_at"].isna(),
        "missing_or_nonpositive_repair_hours": ~(out["repair_hours"] > 0),
        "invalid_observed_flag": ~out["observed"].isin([0, 1]),
        "severity_out_of_range": ~out["severity"].between(1, 5),
        "priority_out_of_range": ~out["priority"].between(1, 5),
    }
    bad = pd.Series(False, index=out.index)
    for reason, mask in checks.items():
        new = mask & ~bad
        report.drop(reason, new.sum())
        bad |= mask
    out = out[~bad]

    duplicated = out["ticket_id"].duplicated(keep="first")
    report.drop("duplicate_ticket_id", duplicated.sum())
    out = out[~duplicated]

    for col in ("category", "subcategory"):
        out[col] = (
            out[col]
            .fillna("")
            .astype(str)
            .map(lambda v: normalize_token(v) if v.strip() else UNKNOWN_CATEGORY)
        )
    out["description"] = out["description"].fillna("").astype(str)
    out["severity"] = out["severity"].astype(int)
    out["priority"] = out["priority"].astype(int)
    out["observed"] = out["observed"].astype(int)

    out = out.sort_values(["created_at", "ticket_id"], kind="mergesort").reset_index(drop=True)
    report.rows_out = len(out)
    log_event(
        logger,
        "training_data_cleaned",
        rows_in=report.rows_in,
        rows_out=report.rows_out,
        dropped=sorted(f"{k}:{v}" for k, v in report.dropped.items()),
    )
    return out, report


def load_historical_tickets(path: Path) -> tuple[pd.DataFrame, CleaningReport]:
    if not path.is_file():
        raise FileNotFoundError(f"training data not found: {path}")
    return clean_tickets(pd.read_csv(path, dtype={"ticket_id": str}, keep_default_na=True))


@dataclass(frozen=True)
class TemporalSplit:
    train: pd.DataFrame
    calibration: pd.DataFrame
    test: pd.DataFrame

    def summary(self) -> dict[str, dict[str, object]]:
        def describe(part: pd.DataFrame) -> dict[str, object]:
            return {
                "rows": len(part),
                "observed": int(part["observed"].sum()),
                "censored": int((part["observed"] == 0).sum()),
                "from": part["created_at"].min().isoformat() if len(part) else None,
                "to": part["created_at"].max().isoformat() if len(part) else None,
            }

        return {
            "train": describe(self.train),
            "calibration": describe(self.calibration),
            "test": describe(self.test),
        }


def temporal_split(df: pd.DataFrame, split: SplitConfig) -> TemporalSplit:
    """Oldest ``train_fraction`` -> train, next ``calibration_fraction`` -> calibration,
    newest remainder -> test. Rows are ordered by ``created_at`` (ties by ``ticket_id``).

    No shuffling: a random split would let the model learn from the future (temporal leakage).
    """
    ordered = df.sort_values(["created_at", "ticket_id"], kind="mergesort").reset_index(drop=True)
    n = len(ordered)
    n_train = int(np.floor(split.train_fraction * n))
    n_cal = int(np.floor(split.calibration_fraction * n))
    if min(n_train, n_cal, n - n_train - n_cal) < 1:
        raise DataValidationError(f"not enough rows ({n}) for a train/calibration/test split")
    return TemporalSplit(
        train=ordered.iloc[:n_train].reset_index(drop=True),
        calibration=ordered.iloc[n_train : n_train + n_cal].reset_index(drop=True),
        test=ordered.iloc[n_train + n_cal :].reset_index(drop=True),
    )
