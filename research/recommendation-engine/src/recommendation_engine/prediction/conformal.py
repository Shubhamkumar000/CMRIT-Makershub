"""M4 - conformal calibration (MAPIE) around the LightGBM quantile model.

This is a CALIBRATION LAYER, not an independent model: it adjusts M3's interval edges so that
their empirical coverage on held-out data matches the nominal level.

Method: conformalized quantile regression (CQR; Romano, Patterson & Candes, 2019) via MAPIE's
``ConformalizedQuantileRegressor`` with ``prefit=True``, fitted on the CALIBRATION split
(the 15 % between training and test in the temporal split). For each symmetric pair of quantile
levels in the configuration, e.g. (0.10, 0.90) -> 80 % and (0.25, 0.75) -> 50 %, MAPIE computes a
correction for the lower and the upper edge on the ``ln(hours)`` scale (so corrections are
multiplicative in hours). Split CQR corrections do not depend on the ticket, so they are stored
as numbers; applying them at request time needs neither MAPIE nor the calibration data. The fit
verifies that MAPIE's corrections are indeed constant.

The median is not changed. After adjustment quantiles are re-sorted (rearrangement).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Self

import numpy as np
import pandas as pd

from recommendation_engine.prediction.base import (
    DistributionCalibrator,
    ModelUnavailableError,
    RepairTimeDistribution,
)
from recommendation_engine.prediction.distribution import InterpolatedQuantileDistribution
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.preprocessing import (
    library_versions,
    load_artifact,
    log_target,
    observed_rows,
    require_module,
    save_artifact,
)
from recommendation_engine.schemas.features import FeatureVector

_CONSTANT_TOLERANCE = 1e-8


def symmetric_pairs(levels: list[float]) -> list[tuple[float, float, float]]:
    """``(lower, upper, confidence)`` for every level pair ``(t, 1 - t)`` present in ``levels``."""
    pairs = []
    for lower in levels:
        upper = round(1.0 - lower, 10)
        if lower < 0.5 and any(abs(upper - u) < 1e-9 for u in levels):
            pairs.append((lower, upper, round(upper - lower, 10)))
    return pairs


class MapieConformalCalibrator(DistributionCalibrator):
    name = "mapie_conformal"
    artifact_name = "mapie_conformal.joblib"
    base_model = LightGBMQuantileModel.name

    def __init__(
        self,
        levels: list[float],
        corrections: dict[float, tuple[float, float]],
        *,
        base_signature: str | None,
        metadata: dict[str, Any] | None = None,
    ):
        self.levels = [float(t) for t in levels]
        self.corrections = {float(k): (float(v[0]), float(v[1])) for k, v in corrections.items()}
        self.base_signature = base_signature
        self.metadata = dict(metadata or {})

    # ------------------------------------------------------------------ fitting

    @classmethod
    def fit(
        cls,
        base: LightGBMQuantileModel,
        X_calibration: pd.DataFrame,
        durations_hours: np.ndarray,
        observed: np.ndarray | None = None,
    ) -> Self:
        mapie_regression = require_module(cls.name, "mapie.regression")
        mask = observed_rows(len(X_calibration), observed)
        features = base.encode(X_calibration)[mask]
        target = log_target(np.asarray(durations_hours)[mask], base.min_repair_hours)
        if 0.5 not in base.regressors:
            raise ValueError("base model must include the 0.5 quantile")

        corrections: dict[float, tuple[float, float]] = {}
        coverage: dict[str, dict[str, float]] = {}
        for lower, upper, confidence in symmetric_pairs(base.levels):
            regs = base.regressors
            cqr = mapie_regression.ConformalizedQuantileRegressor(
                estimator=[regs[lower], regs[upper], regs[0.5]],
                confidence_level=confidence,
                prefit=True,
            ).conformalize(features, target)
            _, intervals = cqr.predict_interval(features)
            raw_lo, raw_hi = regs[lower].predict(features), regs[upper].predict(features)
            delta_lo = raw_lo - intervals[:, 0, 0]
            delta_hi = intervals[:, 1, 0] - raw_hi
            if np.ptp(delta_lo) > _CONSTANT_TOLERANCE or np.ptp(delta_hi) > _CONSTANT_TOLERANCE:
                raise RuntimeError("MAPIE CQR corrections are not constant across rows")
            corrections[confidence] = (float(delta_lo[0]), float(delta_hi[0]))
            coverage[f"{confidence:.2f}"] = {
                "raw": float(np.mean((target >= raw_lo) & (target <= raw_hi))),
                "calibrated": float(
                    np.mean((target >= intervals[:, 0, 0]) & (target <= intervals[:, 1, 0]))
                ),
            }
        return cls(
            base.levels,
            corrections,
            base_signature=base.signature,
            metadata={
                "n_calibration": int(mask.sum()),
                "calibration_coverage": coverage,
                "method": "MAPIE ConformalizedQuantileRegressor (split CQR, prefit)",
            },
        )

    # ------------------------------------------------------------------ runtime

    def supports(self, model_name: str) -> bool:
        return model_name == self.base_model

    def calibrate_log_quantiles(self, log_q: np.ndarray) -> np.ndarray:
        """Apply the corrections to quantiles on the log scale (1-D, aligned with ``levels``)."""
        adjusted = np.array(log_q, dtype=float)
        for confidence, (delta_lo, delta_hi) in self.corrections.items():
            lower, upper = (1.0 - confidence) / 2.0, (1.0 + confidence) / 2.0
            i_lo = int(np.argmin(np.abs(np.array(self.levels) - lower)))
            i_hi = int(np.argmin(np.abs(np.array(self.levels) - upper)))
            adjusted[i_lo] -= delta_lo
            adjusted[i_hi] += delta_hi
        return np.sort(adjusted)

    def calibrate(
        self, distribution: RepairTimeDistribution, features: FeatureVector
    ) -> RepairTimeDistribution:
        log_q = np.log([max(distribution.quantile(t), 1e-9) for t in self.levels])
        return InterpolatedQuantileDistribution(
            self.levels, np.exp(self.calibrate_log_quantiles(log_q))
        )

    # ------------------------------------------------------------------ persistence

    def save(self, directory: Path) -> Path:
        return save_artifact(
            directory,
            self.artifact_name,
            {
                "model": self.name,
                "levels": self.levels,
                "corrections": self.corrections,
                "base_model": self.base_model,
                "base_signature": self.base_signature,
                "metadata": self.metadata,
                "versions": library_versions("mapie"),
            },
        )

    @classmethod
    def load(cls, directory: Path) -> Self:
        payload = load_artifact(directory, cls.artifact_name, cls.name)
        if payload.get("base_model") != cls.base_model:
            raise ModelUnavailableError(cls.name, "calibrator was fitted for a different model")
        return cls(
            payload["levels"],
            payload["corrections"],
            base_signature=payload.get("base_signature"),
            metadata=payload.get("metadata"),
        )
