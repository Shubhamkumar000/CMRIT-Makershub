"""Fitted, deterministic encoding of feature frames for the ML models, plus artifact helpers.

Two encodings of the same features:

* :meth:`TabularEncoder.ordinal` - categorical codes as integers (unknown -> NaN), numeric values
  as-is (missing -> NaN). Used by LightGBM with native categorical handling.
* :meth:`TabularEncoder.onehot` - one-hot categoricals (unknown -> all zeros), numeric values
  median-imputed plus a 0/1 missing indicator per numeric column. Used by the decision tree,
  NGBoost and the random survival forest (which do not accept NaN / need readable splits).

The vocabulary and medians are learned on the TRAINING split only and stored with each model.
"""

from __future__ import annotations

import hashlib
import importlib
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from recommendation_engine.prediction.base import ModelUnavailableError


class TabularEncoder:
    def __init__(self, categorical: Sequence[str], numeric: Sequence[str]):
        self.categorical = list(categorical)
        self.numeric = list(numeric)
        self.vocabulary: dict[str, list[str]] = {}
        self.medians: dict[str, float] = {}

    @property
    def columns(self) -> list[str]:
        return [*self.categorical, *self.numeric]

    def fit(self, X: pd.DataFrame) -> TabularEncoder:
        self.vocabulary = {
            c: sorted({str(v) for v in X[c].dropna().unique()}) for c in self.categorical
        }
        self.medians = {}
        for c in self.numeric:
            values = pd.to_numeric(X[c], errors="coerce")
            median = values.median()
            self.medians[c] = float(median) if pd.notna(median) else 0.0
        return self

    def _numeric(self, X: pd.DataFrame) -> np.ndarray:
        if not self.numeric:
            return np.empty((len(X), 0))
        return np.column_stack(
            [pd.to_numeric(X[c], errors="coerce").to_numpy(dtype=float) for c in self.numeric]
        )

    # ------------------------------------------------------------------ ordinal

    def ordinal(self, X: pd.DataFrame) -> np.ndarray:
        cats = []
        for c in self.categorical:
            index = {v: i for i, v in enumerate(self.vocabulary[c])}
            cats.append(np.array([index.get(str(v), np.nan) for v in X[c]], dtype=float))
        cat_block = np.column_stack(cats) if cats else np.empty((len(X), 0))
        return np.hstack([cat_block, self._numeric(X)])

    @property
    def ordinal_feature_names(self) -> list[str]:
        return self.columns

    @property
    def ordinal_categorical_indices(self) -> list[int]:
        return list(range(len(self.categorical)))

    # ------------------------------------------------------------------ one-hot

    def onehot(self, X: pd.DataFrame) -> np.ndarray:
        blocks = []
        for c in self.categorical:
            values = X[c].astype(str).to_numpy()
            vocab = np.array(self.vocabulary[c], dtype=object)
            blocks.append((values[:, None] == vocab[None, :]).astype(float))
        numeric = self._numeric(X)
        missing = np.isnan(numeric).astype(float)
        medians = np.array([self.medians[c] for c in self.numeric], dtype=float)
        imputed = np.where(np.isnan(numeric), medians, numeric)
        return np.hstack([*blocks, imputed, missing])

    @property
    def onehot_feature_names(self) -> list[str]:
        names = [f"{c}={v}" for c in self.categorical for v in self.vocabulary[c]]
        return [*names, *self.numeric, *(f"{c}_missing" for c in self.numeric)]

    # ------------------------------------------------------------------ persistence

    def to_dict(self) -> dict[str, Any]:
        return {
            "categorical": self.categorical,
            "numeric": self.numeric,
            "vocabulary": self.vocabulary,
            "medians": self.medians,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> TabularEncoder:
        enc = cls(data["categorical"], data["numeric"])
        enc.vocabulary = {k: list(v) for k, v in data["vocabulary"].items()}
        enc.medians = {k: float(v) for k, v in data["medians"].items()}
        return enc


def log_target(durations_hours: np.ndarray, floor_hours: float) -> np.ndarray:
    """``ln(max(T, floor))``. Quantiles are equivariant under this monotone map."""
    return np.log(np.maximum(np.asarray(durations_hours, dtype=float), floor_hours))


def observed_rows(n: int, observed: np.ndarray | None) -> np.ndarray:
    return np.ones(n, dtype=bool) if observed is None else np.asarray(observed) == 1


# =========================================================================== artifacts


def require_module(model_name: str, module: str) -> Any:
    """Import an optional ML dependency, converting failures into ModelUnavailableError."""
    try:
        return importlib.import_module(module)
    except (ImportError, OSError) as exc:  # OSError: e.g. missing libomp for LightGBM on macOS
        first_line = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
        raise ModelUnavailableError(model_name, f"{module} import failed ({first_line})") from exc


def library_versions(*modules: str) -> dict[str, str]:
    versions = {}
    for name in ("numpy", "pandas", "sklearn", *modules):
        try:
            versions[name] = str(importlib.import_module(name).__version__)
        except Exception:
            versions[name] = "unavailable"
    return versions


def file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def training_signature(**parts: Any) -> str:
    """Deterministic id of a training run (model, data hash, config fingerprint, seed...)."""
    blob = json.dumps(parts, sort_keys=True, default=str)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


def save_artifact(directory: Path, filename: str, payload: dict[str, Any]) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / filename
    joblib.dump(payload, path, compress=3)
    return path


def load_artifact(directory: Path, filename: str, model_name: str) -> dict[str, Any]:
    path = directory / filename
    if not path.is_file():
        raise ModelUnavailableError(model_name, f"artifact missing ({filename})")
    try:
        payload = joblib.load(path)
    except (ImportError, OSError) as exc:
        first_line = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
        raise ModelUnavailableError(model_name, f"cannot load artifact ({first_line})") from exc
    except Exception as exc:
        raise ModelUnavailableError(model_name, f"corrupt artifact ({type(exc).__name__})") from exc
    if not isinstance(payload, dict) or payload.get("model") != model_name:
        raise ModelUnavailableError(model_name, "artifact does not belong to this model")
    return payload
