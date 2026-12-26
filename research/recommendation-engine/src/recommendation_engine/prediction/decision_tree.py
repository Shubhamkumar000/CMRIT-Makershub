"""M2 - shallow, interpretable decision tree (comparison baseline).

A ``DecisionTreeRegressor`` (default depth 3) on ``ln(repair hours)`` partitions tickets into a
handful of readable groups (e.g. "category=HVAC and hour_of_day > 16.5"). The predictive
distribution for a ticket is the empirical distribution of TRAINING repair times in its leaf,
summarised by the configured quantiles. :meth:`rules` prints the whole model.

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
from recommendation_engine.prediction.preprocessing import log_target, observed_rows


class DecisionTreeModel(ArtifactModel):
    name = "decision_tree"
    description = "M2: shallow decision tree on log repair time; leaf-wise empirical quantiles."
    artifact_name = "decision_tree.joblib"

    @classmethod
    def params_from_config(cls, config: EngineConfig) -> dict[str, Any]:
        return config.models.decision_tree.model_dump()

    def fit(
        self, X: pd.DataFrame, durations_hours: np.ndarray, observed: np.ndarray | None = None
    ) -> Self:
        from sklearn.tree import DecisionTreeRegressor

        X = self._frame(X)
        self.encoder.fit(X)
        mask = observed_rows(len(X), observed)
        features = self.encoder.onehot(X)[mask]
        hours = np.maximum(np.asarray(durations_hours, dtype=float)[mask], self.min_repair_hours)
        self.tree = DecisionTreeRegressor(
            max_depth=self.params["max_depth"],
            min_samples_leaf=self.params["min_samples_leaf"],
            random_state=self.seed,
        ).fit(features, log_target(hours, self.min_repair_hours))
        leaves = self.tree.apply(features)
        self.leaf_quantiles = {
            int(leaf): [float(v) for v in np.quantile(hours[leaves == leaf], self.levels)]
            for leaf in np.unique(leaves)
        }
        self.leaf_counts = {int(leaf): int((leaves == leaf).sum()) for leaf in np.unique(leaves)}
        self._fitted = True
        return self

    def predict_frame(self, X: pd.DataFrame) -> list[RepairTimeDistribution]:
        self._check_fitted()
        leaves = self.tree.apply(self.encoder.onehot(self._frame(X)))
        return [
            InterpolatedQuantileDistribution(self.levels, self.leaf_quantiles[int(leaf)])
            for leaf in leaves
        ]

    def rules(self) -> str:
        """Human-readable tree with each leaf's sample count and quantiles (hours)."""
        from sklearn.tree import export_text

        self._check_fitted()
        text = export_text(
            self.tree, feature_names=self.encoder.onehot_feature_names, decimals=2
        ).rstrip()
        lines = [
            "Decision tree (M2) on ln(repair hours). 'value' is the mean log repair time.",
            text,
            "",
            "Leaf repair-time quantiles (hours):",
        ]
        keys = [f"q{round(t * 100):02d}" for t in self.levels]
        for leaf, values in sorted(self.leaf_quantiles.items()):
            summary = ", ".join(f"{k}={v:.2f}" for k, v in zip(keys, values, strict=True))
            lines.append(f"  leaf {leaf:>3} (n={self.leaf_counts[leaf]:>4}): {summary}")
        return "\n".join(lines)

    def _state(self) -> dict[str, Any]:
        return {
            "tree": self.tree,
            "leaf_quantiles": self.leaf_quantiles,
            "leaf_counts": self.leaf_counts,
        }

    def _restore(self, state: dict[str, Any]) -> None:
        self.tree = state["tree"]
        self.leaf_quantiles = {int(k): list(v) for k, v in state["leaf_quantiles"].items()}
        self.leaf_counts = {int(k): int(v) for k, v in state["leaf_counts"].items()}
