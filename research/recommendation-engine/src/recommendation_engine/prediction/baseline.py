"""M1 - per-category empirical quantile baseline.

For each fault category, the empirical quantiles of historical (resolved) repair durations, e.g.
``PROJECTOR: q50 = 1.5 h, q90 = 4.0 h``. Categories with too few observations, unseen categories
and tickets without a category use the global quantiles.

It needs no ML library, so it is the final fallback. Its artifact is plain JSON so the numbers
can be inspected and cited directly.

Limitation: trained on resolved tickets only (``supports_censoring = False``). Censored (still
open) tickets tend to be the long ones, so the quantiles are biased slightly low.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Self

import numpy as np
import pandas as pd

from recommendation_engine.prediction.base import (
    ModelUnavailableError,
    RepairTimeDistribution,
    RepairTimeModel,
)
from recommendation_engine.prediction.distribution import InterpolatedQuantileDistribution
from recommendation_engine.schemas.features import UNKNOWN_CATEGORY
from recommendation_engine.schemas.prediction import quantile_key

ARTIFACT_NAME = "per_category_baseline.json"


class PerCategoryBaseline(RepairTimeModel):
    name = "per_category_baseline"
    description = "M1: empirical repair-time quantiles per fault category (no ML dependency)."

    def __init__(self, levels: list[float], min_category_samples: int = 20):
        self.levels = [float(t) for t in levels]
        self.min_category_samples = int(min_category_samples)
        self.global_quantiles: list[float] | None = None
        self.category_quantiles: dict[str, list[float]] = {}
        self.category_counts: dict[str, int] = {}
        self.n_train = 0
        self.metadata: dict[str, Any] = {}

    # ------------------------------------------------------------------ training

    def fit(
        self,
        X: pd.DataFrame,
        durations_hours: np.ndarray,
        observed: np.ndarray | None = None,
    ) -> Self:
        durations = np.asarray(durations_hours, dtype=float)
        mask = (
            np.ones(len(durations), dtype=bool) if observed is None else np.asarray(observed) == 1
        )
        categories = X["category"].to_numpy()[mask]
        durations = durations[mask]
        if len(durations) == 0:
            raise ValueError("no observed repair durations to fit on")

        self.n_train = int(len(durations))
        self.global_quantiles = self._quantiles(durations)
        self.category_quantiles, self.category_counts = {}, {}
        for category in sorted(set(categories)):
            values = durations[categories == category]
            self.category_counts[str(category)] = int(len(values))
            if category != UNKNOWN_CATEGORY and len(values) >= self.min_category_samples:
                self.category_quantiles[str(category)] = self._quantiles(values)
        return self

    def _quantiles(self, values: np.ndarray) -> list[float]:
        # "linear" (Hyndman & Fan type 7), numpy's default: deterministic and well known.
        return [float(v) for v in np.quantile(values, self.levels, method="linear")]

    # ------------------------------------------------------------------ prediction

    def quantiles_for(self, category: str | None) -> tuple[list[float], bool]:
        """Quantile values for ``category`` and whether the category-specific row was used."""
        if self.global_quantiles is None:
            raise ModelUnavailableError(self.name, "model is not fitted")
        if category is not None and category in self.category_quantiles:
            return self.category_quantiles[category], True
        return self.global_quantiles, False

    def predict_frame(self, X: pd.DataFrame) -> list[RepairTimeDistribution]:
        return [
            InterpolatedQuantileDistribution(self.levels, self.quantiles_for(category)[0])
            for category in X["category"]
        ]

    # ------------------------------------------------------------------ persistence

    def to_dict(self) -> dict[str, Any]:
        if self.global_quantiles is None:
            raise ModelUnavailableError(self.name, "model is not fitted")

        def keyed(values: list[float]) -> dict[str, float]:
            return {quantile_key(t): round(v, 6) for t, v in zip(self.levels, values, strict=True)}

        return {
            "model": self.name,
            "levels": self.levels,
            "min_category_samples": self.min_category_samples,
            "n_train_observed": self.n_train,
            "global": keyed(self.global_quantiles),
            "categories": {c: keyed(v) for c, v in sorted(self.category_quantiles.items())},
            "category_counts": dict(sorted(self.category_counts.items())),
            "metadata": self.metadata,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Self:
        levels = [float(t) for t in data["levels"]]
        keys = [quantile_key(t) for t in levels]
        model = cls(levels, data["min_category_samples"])
        model.global_quantiles = [float(data["global"][k]) for k in keys]
        model.category_quantiles = {
            c: [float(q[k]) for k in keys] for c, q in data["categories"].items()
        }
        model.category_counts = {c: int(n) for c, n in data["category_counts"].items()}
        model.n_train = int(data["n_train_observed"])
        model.metadata = dict(data.get("metadata", {}))
        return model

    def save(self, directory: Path) -> Path:
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / ARTIFACT_NAME
        payload = self.to_dict()
        payload["metadata"] = {
            **payload["metadata"],
            "saved_at": datetime.now(UTC).isoformat(timespec="seconds"),
        }
        path.write_text(json.dumps(payload, indent=2) + "\n")
        return path

    @classmethod
    def load(cls, directory: Path) -> Self:
        path = directory / ARTIFACT_NAME
        if not path.is_file():
            raise ModelUnavailableError(cls.name, f"artifact missing ({ARTIFACT_NAME})")
        try:
            return cls.from_dict(json.loads(path.read_text()))
        except (KeyError, ValueError, TypeError) as exc:
            raise ModelUnavailableError(cls.name, f"corrupt artifact ({exc})") from exc
