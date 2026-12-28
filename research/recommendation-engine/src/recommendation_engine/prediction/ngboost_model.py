"""M5 - NGBoost with a log-normal predictive distribution.

Natural-gradient boosting fits both log-normal parameters (``mu``, ``sigma``) per ticket, so the
readiness probability comes from the exact CDF ``P(T <= t) = Phi((ln t - mu) / sigma)``.

Determinism: fixed ``random_state`` for NGBoost and for its tree base learner.
Trained on resolved tickets only.
"""

from __future__ import annotations

from typing import Any, Self

import numpy as np
import pandas as pd

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.base import RepairTimeDistribution
from recommendation_engine.prediction.distribution import LogNormalDistribution
from recommendation_engine.prediction.ml_base import ArtifactModel
from recommendation_engine.prediction.preprocessing import observed_rows, require_module


class NGBoostModel(ArtifactModel):
    name = "ngboost"
    description = "M5: NGBoost with a log-normal predictive distribution (exact CDF)."
    artifact_name = "ngboost.joblib"
    required_modules = ("ngboost",)

    @classmethod
    def params_from_config(cls, config: EngineConfig) -> dict[str, Any]:
        return config.models.ngboost.model_dump()

    def fit(
        self, X: pd.DataFrame, durations_hours: np.ndarray, observed: np.ndarray | None = None
    ) -> Self:
        ngboost = require_module(self.name, "ngboost")
        from ngboost.distns import LogNormal
        from sklearn.tree import DecisionTreeRegressor

        X = self._frame(X)
        self.encoder.fit(X)
        mask = observed_rows(len(X), observed)
        features = self.encoder.onehot(X)[mask]
        target = np.maximum(np.asarray(durations_hours, dtype=float)[mask], self.min_repair_hours)
        self.ngb = ngboost.NGBRegressor(
            Dist=LogNormal,
            Base=DecisionTreeRegressor(
                criterion="squared_error", max_depth=3, random_state=self.seed
            ),
            n_estimators=self.params["n_estimators"],
            learning_rate=self.params["learning_rate"],
            minibatch_frac=self.params["minibatch_frac"],
            random_state=self.seed,
            verbose=False,
        ).fit(features, target)
        self._fitted = True
        return self

    def predict_params(self, X: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
        """Per-row ``(mu, sigma)`` of ``ln T``."""
        self._check_fitted()
        params = self.ngb.pred_dist(self.encoder.onehot(self._frame(X))).params
        return np.log(np.asarray(params["scale"])), np.asarray(params["s"])

    def predict_frame(self, X: pd.DataFrame) -> list[RepairTimeDistribution]:
        mu, sigma = self.predict_params(X)
        return [LogNormalDistribution(m, s) for m, s in zip(mu, sigma, strict=True)]

    def _state(self) -> dict[str, Any]:
        return {"ngb": self.ngb}

    def _restore(self, state: dict[str, Any]) -> None:
        self.ngb = state["ngb"]
