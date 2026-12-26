"""Shared persistence and configuration for the joblib-backed models (M2, M3, M5, M6)."""

from __future__ import annotations

from abc import abstractmethod
from pathlib import Path
from typing import Any, ClassVar, Self

import pandas as pd

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.base import ModelUnavailableError, RepairTimeModel
from recommendation_engine.prediction.preprocessing import (
    TabularEncoder,
    library_versions,
    load_artifact,
    require_module,
    save_artifact,
)


class ArtifactModel(RepairTimeModel):
    artifact_name: ClassVar[str]
    required_modules: ClassVar[tuple[str, ...]] = ()

    def __init__(
        self,
        levels: list[float],
        encoder: TabularEncoder,
        *,
        seed: int,
        min_repair_hours: float,
        params: dict[str, Any],
    ):
        self.levels = [float(t) for t in levels]
        self.encoder = encoder
        self.seed = int(seed)
        self.min_repair_hours = float(min_repair_hours)
        self.params = dict(params)
        self.metadata: dict[str, Any] = {}
        self.signature: str | None = None
        self._fitted = False

    # ------------------------------------------------------------------ construction

    @classmethod
    def params_from_config(cls, config: EngineConfig) -> dict[str, Any]:  # pragma: no cover
        return {}

    @classmethod
    def from_config(cls, config: EngineConfig) -> Self:
        return cls(
            config.prediction.quantile_levels,
            TabularEncoder(config.features.categorical, config.features.numeric),
            seed=config.reproducibility.random_seed,
            min_repair_hours=config.prediction.min_repair_hours,
            params=cls.params_from_config(config),
        )

    # ------------------------------------------------------------------ model-specific state

    @abstractmethod
    def _state(self) -> dict[str, Any]:
        """Fitted objects to persist."""

    @abstractmethod
    def _restore(self, state: dict[str, Any]) -> None:
        """Inverse of :meth:`_state`."""

    def _check_fitted(self) -> None:
        if not self._fitted:
            raise ModelUnavailableError(self.name, "model is not fitted")

    def _frame(self, X: pd.DataFrame) -> pd.DataFrame:
        missing = [c for c in self.encoder.columns if c not in X.columns]
        if missing:
            raise ValueError(f"{self.name}: feature columns missing: {missing}")
        return X

    # ------------------------------------------------------------------ persistence

    def save(self, directory: Path) -> Path:
        self._check_fitted()
        return save_artifact(
            directory,
            self.artifact_name,
            {
                "model": self.name,
                "levels": self.levels,
                "encoder": self.encoder.to_dict(),
                "seed": self.seed,
                "min_repair_hours": self.min_repair_hours,
                "params": self.params,
                "metadata": self.metadata,
                "signature": self.signature,
                "versions": library_versions(*self.required_modules),
                "state": self._state(),
            },
        )

    @classmethod
    def load(cls, directory: Path) -> Self:
        for module in cls.required_modules:
            require_module(cls.name, module)
        payload = load_artifact(directory, cls.artifact_name, cls.name)
        model = cls(
            payload["levels"],
            TabularEncoder.from_dict(payload["encoder"]),
            seed=payload["seed"],
            min_repair_hours=payload["min_repair_hours"],
            params=payload["params"],
        )
        model.metadata = dict(payload.get("metadata", {}))
        model.signature = payload.get("signature")
        model._restore(payload["state"])
        model._fitted = True
        return model
