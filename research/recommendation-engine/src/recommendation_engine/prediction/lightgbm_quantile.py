"""M3 - LightGBM quantile regression (primary model).

One gradient-boosted model per quantile level (default 0.05, 0.10, ..., 0.95), each
minimising the pinball loss on ``ln(repair hours)``. Because quantiles are equivariant under
monotone transforms, ``exp`` of a log-scale quantile is the same quantile in hours. The
quantiles are turned into a full distribution by
:class:`~recommendation_engine.prediction.distribution.InterpolatedQuantileDistribution`
(which also repairs any quantile crossing).

Determinism: ``deterministic=True``, ``force_row_wise=True``, single thread, fixed seed.
Trained on resolved tickets only.
"""

from __future__ import annotations

from typing import Any, Self

import numpy as np
import pandas as pd

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.base import RepairTimeDistribution
from recommendation_engine.prediction.distribution import InterpolatedQuantileDistribution
from recommendation_engine.prediction.ml_base import ArtifactModel
from recommendation_engine.prediction.preprocessing import (
    log_target,
    observed_rows,
    require_module,
)


class LightGBMQuantileModel(ArtifactModel):
    name = "lightgbm_quantile"
    description = "M3: LightGBM quantile regression on log repair time (primary model)."
    artifact_name = "lightgbm_quantile.joblib"
    required_modules = ("lightgbm",)

    @classmethod
    def params_from_config(cls, config: EngineConfig) -> dict[str, Any]:
        return config.models.lightgbm.model_dump()

    def make_regressor(self, alpha: float) -> Any:
        lgb = require_module(self.name, "lightgbm")
        return lgb.LGBMRegressor(
            objective="quantile",
            alpha=alpha,
            n_estimators=self.params["n_estimators"],
            learning_rate=self.params["learning_rate"],
            num_leaves=self.params["num_leaves"],
            min_child_samples=self.params["min_child_samples"],
            random_state=self.seed,
            deterministic=True,
            force_row_wise=True,
            n_jobs=1,
            verbose=-1,
        )

    def fit(
        self, X: pd.DataFrame, durations_hours: np.ndarray, observed: np.ndarray | None = None
    ) -> Self:
        X = self._frame(X)
        self.encoder.fit(X)
        mask = observed_rows(len(X), observed)
        features = self.encoder.ordinal(X)[mask]
        target = log_target(np.asarray(durations_hours)[mask], self.min_repair_hours)
        self.regressors = {
            tau: self.make_regressor(tau).fit(
                features, target, categorical_feature=self.encoder.ordinal_categorical_indices
            )
            for tau in self.levels
        }
        self._fitted = True
        return self

    def encode(self, X: pd.DataFrame) -> np.ndarray:
        return self.encoder.ordinal(self._frame(X))

    def predict_log_quantiles(self, X: pd.DataFrame) -> np.ndarray:
        """Raw (possibly crossing) quantile predictions on the log scale, shape (n, levels)."""
        self._check_fitted()
        features = self.encode(X)
        return np.column_stack([self.regressors[tau].predict(features) for tau in self.levels])

    def predict_frame(self, X: pd.DataFrame) -> list[RepairTimeDistribution]:
        log_q = self.predict_log_quantiles(X)
        return [InterpolatedQuantileDistribution(self.levels, np.exp(row)) for row in log_q]

    def _state(self) -> dict[str, Any]:
        return {"regressors": self.regressors}

    def _restore(self, state: dict[str, Any]) -> None:
        self.regressors = {float(k): v for k, v in state["regressors"].items()}
