"""M6 - Random Survival Forest (EXPERIMENTAL).

The only repair-time model that uses censored tickets (still open, or closed without a confirmed
repair) in training instead of discarding them. It predicts a survival curve ``S(t) = P(T > t)``;
``P(T <= t) = 1 - S(t)``.

Status: implemented and evaluated on SYNTHETIC data only. It has NOT been validated against live
operational data with real censoring and is therefore not in the default fallback chain. It can
be selected explicitly (``model_name="random_survival_forest"`` / config) through the same
predictor interface.

Durations are rounded UP to ``time_resolution_hours`` before fitting. This bounds the number of
distinct event times (and so the artifact size) and is conservative (never shortens a repair).
Survival beyond the last observed event time is not identified; see
:class:`~recommendation_engine.prediction.distribution.SurvivalStepDistribution`.
"""

from __future__ import annotations

from typing import Any, Self

import numpy as np
import pandas as pd

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.base import RepairTimeDistribution
from recommendation_engine.prediction.distribution import SurvivalStepDistribution
from recommendation_engine.prediction.ml_base import ArtifactModel
from recommendation_engine.prediction.preprocessing import require_module


class RandomSurvivalForestModel(ArtifactModel):
    name = "random_survival_forest"
    description = "M6 (experimental): random survival forest using censored tickets."
    artifact_name = "random_survival_forest.joblib"
    required_modules = ("sksurv",)
    supports_censoring = True

    @classmethod
    def params_from_config(cls, config: EngineConfig) -> dict[str, Any]:
        return config.models.random_survival_forest.model_dump()

    def _discretise(self, durations: np.ndarray) -> np.ndarray:
        step = self.params["time_resolution_hours"]
        return np.maximum(np.ceil(np.asarray(durations, dtype=float) / step) * step, step)

    def fit(
        self, X: pd.DataFrame, durations_hours: np.ndarray, observed: np.ndarray | None = None
    ) -> Self:
        require_module(self.name, "sksurv")
        from sksurv.ensemble import RandomSurvivalForest
        from sksurv.util import Surv

        X = self._frame(X)
        self.encoder.fit(X)
        events = np.ones(len(X), dtype=bool) if observed is None else np.asarray(observed) == 1
        target = Surv.from_arrays(event=events, time=self._discretise(durations_hours))
        self.forest = RandomSurvivalForest(
            n_estimators=self.params["n_estimators"],
            min_samples_leaf=self.params["min_samples_leaf"],
            max_depth=self.params["max_depth"],
            random_state=self.seed,
            n_jobs=1,
        ).fit(self.encoder.onehot(X), target)
        self.metadata["n_events"] = int(events.sum())
        self.metadata["n_censored"] = int((~events).sum())
        self._fitted = True
        return self

    def predict_frame(self, X: pd.DataFrame) -> list[RepairTimeDistribution]:
        self._check_fitted()
        curves = self.forest.predict_survival_function(
            self.encoder.onehot(self._frame(X)), return_array=True
        )
        times = self.forest.unique_times_
        return [SurvivalStepDistribution(times, curve) for curve in curves]

    def risk_scores(self, X: pd.DataFrame) -> np.ndarray:
        """Higher = expected to finish sooner (the forest's cumulative-hazard risk score)."""
        self._check_fitted()
        return np.asarray(self.forest.predict(self.encoder.onehot(self._frame(X))))

    def _state(self) -> dict[str, Any]:
        return {"forest": self.forest}

    def _restore(self, state: dict[str, Any]) -> None:
        self.forest = state["forest"]
