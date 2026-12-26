"""Layer 1 contracts: repair-time distributions, models and calibrators.

Every repair-time model (baseline, decision tree, LightGBM quantiles, NGBoost, survival forest)
produces a :class:`RepairTimeDistribution`. The decision layer never sees these objects: the
:class:`~recommendation_engine.prediction.predictor.RepairTimePredictor` reduces them to a plain
:class:`~recommendation_engine.schemas.prediction.RepairTimePrediction`.

Units: repair time ``T`` is measured in hours from ``ticket.created_at``.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Sequence
from pathlib import Path
from typing import ClassVar, Self

import numpy as np
import pandas as pd

from recommendation_engine.schemas.features import FeatureVector
from recommendation_engine.schemas.prediction import quantile_key


class ModelUnavailableError(RuntimeError):
    """A model cannot be used (artifact missing, import failure, not fitted...)."""

    def __init__(self, model_name: str, reason: str):
        super().__init__(f"{model_name}: {reason}")
        self.model_name = model_name
        self.reason = reason


class RepairTimeDistribution(ABC):
    """Predictive distribution of the repair time ``T`` (hours) for one ticket."""

    @abstractmethod
    def cdf(self, t_hours: float) -> float:
        """``P(T <= t)``. Must be non-decreasing in ``t`` and 0 for ``t <= 0``."""

    @abstractmethod
    def quantile(self, tau: float) -> float:
        """Smallest ``t`` with ``P(T <= t) >= tau``, for ``tau`` in (0, 1)."""

    def cdf_many(self, t_hours: np.ndarray) -> np.ndarray:
        """Vectorised :meth:`cdf` (subclasses override for speed)."""
        return np.array([self.cdf(float(t)) for t in np.asarray(t_hours, dtype=float)])

    def survival(self, t_hours: float) -> float:
        """``P(T > t)``."""
        return 1.0 - self.cdf(t_hours)

    def quantiles(self, levels: Sequence[float]) -> dict[str, float]:
        """Quantiles keyed ``q10``, ``q50``... guaranteed non-decreasing."""
        values = np.maximum.accumulate([max(0.0, float(self.quantile(t))) for t in levels])
        return {quantile_key(t): float(v) for t, v in zip(levels, values, strict=True)}


class RepairTimeModel(ABC):
    """A trainable repair-time model.

    Implementations must be deterministic given their training data, configuration and seed.
    """

    name: ClassVar[str]
    description: ClassVar[str] = ""
    supports_censoring: ClassVar[bool] = False

    @abstractmethod
    def fit(
        self,
        X: pd.DataFrame,
        durations_hours: np.ndarray,
        observed: np.ndarray | None = None,
    ) -> Self:
        """Fit on feature rows ``X`` and repair durations.

        ``observed[i]`` is 1 if ticket ``i`` was resolved (duration exact) and 0 if it was still
        open at extraction time (duration is a lower bound, i.e. right-censored). Models with
        ``supports_censoring = False`` must train on observed rows only.
        """

    @abstractmethod
    def predict_frame(self, X: pd.DataFrame) -> list[RepairTimeDistribution]:
        """One distribution per row of ``X``."""

    def predict_distribution(self, features: FeatureVector) -> RepairTimeDistribution:
        return self.predict_frame(features.to_frame())[0]

    @abstractmethod
    def save(self, directory: Path) -> Path:
        """Persist the fitted model under ``directory``; return the artifact path."""

    @classmethod
    @abstractmethod
    def load(cls, directory: Path) -> Self:
        """Load from ``directory``. Raise :class:`ModelUnavailableError` if impossible."""


class DistributionCalibrator(ABC):
    """Post-hoc calibration of a model's distribution (e.g. MAPIE conformal, M4).

    A calibrator adjusts an existing prediction; it is not an independent model.
    """

    name: ClassVar[str]

    @abstractmethod
    def supports(self, model_name: str) -> bool:
        """Whether this calibrator was fitted for ``model_name``."""

    @abstractmethod
    def calibrate(
        self, distribution: RepairTimeDistribution, features: FeatureVector
    ) -> RepairTimeDistribution:
        """Return the calibrated distribution."""
