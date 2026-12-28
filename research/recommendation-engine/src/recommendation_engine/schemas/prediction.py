"""Prediction-layer output schemas.

:class:`RepairTimePrediction` is the ONLY prediction object the decision layer receives. It is
plain data: no model objects, no model-specific fields.
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, model_validator

from recommendation_engine.schemas.common import OutputModel

_ORDER_TOLERANCE = 1e-9


def quantile_key(tau: float) -> str:
    """``0.1 -> "q10"``, ``0.5 -> "q50"``, ``0.05 -> "q05"``."""
    if not 0.0 < tau < 1.0:
        raise ValueError(f"quantile level must be in (0, 1), got {tau}")
    return f"q{round(tau * 100):02d}"


def quantile_level(key: str) -> float:
    """Inverse of :func:`quantile_key`."""
    return int(key.removeprefix("q")) / 100.0


class RepairTimePrediction(OutputModel):
    """Repair-time uncertainty for one ticket, summarised for the decision layer."""

    model_requested: str
    model_used: str
    fallback_used: bool
    fallback_reason: str | None = None
    calibrated: bool = Field(description="True if conformal calibration (M4) was applied.")

    quantiles: dict[str, float] = Field(description="Repair-time quantiles in hours, e.g. q50.")
    median_hours: float = Field(ge=0)
    lower_bound_hours: float = Field(ge=0)
    upper_bound_hours: float = Field(ge=0)
    interval_level: float = Field(gt=0, lt=1, description="Nominal coverage of [lower, upper].")

    probability_ready: float = Field(ge=0, le=1)
    hours_until_booking: float = Field(description="Negative if the booking has already started.")
    elapsed_repair_hours: float = Field(ge=0, description="Hours since ticket creation.")
    conditioned_on_elapsed: bool

    warnings: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _check_ordering(self) -> RepairTimePrediction:
        ordered = sorted(self.quantiles.items(), key=lambda kv: quantile_level(kv[0]))
        values = [v for _, v in ordered]
        if any(v < 0 for v in values):
            raise ValueError("quantiles must be non-negative")
        if any(b < a - _ORDER_TOLERANCE for a, b in zip(values, values[1:], strict=False)):
            raise ValueError(f"quantiles must be non-decreasing, got {dict(ordered)}")
        if not (
            self.lower_bound_hours - _ORDER_TOLERANCE
            <= self.median_hours
            <= self.upper_bound_hours + _ORDER_TOLERANCE
        ):
            raise ValueError("require lower_bound_hours <= median_hours <= upper_bound_hours")
        return self


ModelRole = Literal["primary", "fallback", "comparison", "experimental", "auxiliary", "calibration"]


class ModelStatus(OutputModel):
    """Availability of one model, for ``GET /models``."""

    name: str
    role: ModelRole
    available: bool
    in_fallback_chain: bool
    reason: str | None = Field(default=None, description="Why the model is unavailable.")
    description: str = ""
