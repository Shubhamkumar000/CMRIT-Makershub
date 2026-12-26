"""Model-input feature vector (the contract between the feature builder and every model)."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import pandas as pd
from pydantic import Field

from recommendation_engine.schemas.common import OutputModel

UNKNOWN_CATEGORY = "UNKNOWN"


class FeatureVector(OutputModel):
    """Features known at ticket-creation time.

    Nothing observed after the ticket was created may appear here (no temporal leakage).
    Missing operational values are kept as ``None`` (NaN for the models) rather than imputed
    with an invented number.
    """

    category: str = UNKNOWN_CATEGORY
    subcategory: str = UNKNOWN_CATEGORY
    severity: int = Field(ge=1, le=5)
    priority: int = Field(ge=1, le=5)
    hour_of_day: int = Field(ge=0, le=23)
    day_of_week: int = Field(ge=0, le=6, description="Monday = 0.")
    is_weekend: int = Field(ge=0, le=1)
    open_ticket_count: float | None = Field(default=None, ge=0)
    technicians_available: float | None = Field(default=None, ge=0)
    workload_ratio: float | None = Field(
        default=None, ge=0, description="open_ticket_count / max(technicians_available, 1)."
    )
    description: str = Field(default="", description="Used only by the category classifier.")

    def to_record(self, columns: Sequence[str] | None = None) -> dict[str, Any]:
        data = self.model_dump()
        if columns is None:
            return data
        return {c: data[c] for c in columns}

    def to_frame(self, columns: Sequence[str] | None = None) -> pd.DataFrame:
        """Single-row DataFrame; ``None`` becomes NaN for numeric columns."""
        return pd.DataFrame([self.to_record(columns)])
