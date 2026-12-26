"""M7 - TF-IDF + logistic regression ticket-category classifier (AUXILIARY).

Input: ``ticket.description``. Output: ``predicted_category`` and ``confidence`` (the highest
class probability). It never chooses an action. The service uses it only to fill a MISSING
ticket category, and only when the confidence reaches ``[classifier].min_confidence``; the
response then reports ``category_source = CLASSIFIER`` with the confidence.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Self

import numpy as np

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.preprocessing import (
    library_versions,
    load_artifact,
    save_artifact,
)
from recommendation_engine.schemas.features import UNKNOWN_CATEGORY


@dataclass(frozen=True)
class CategoryPrediction:
    predicted_category: str
    confidence: float


class CategoryClassifier:
    name = "category_classifier"
    description = "M7 (auxiliary): TF-IDF + logistic regression; fills a missing category only."
    artifact_name = "category_classifier.joblib"

    def __init__(self, params: dict[str, Any], seed: int):
        self.params = dict(params)
        self.seed = int(seed)
        self.pipeline: Any = None
        self.metadata: dict[str, Any] = {}

    @classmethod
    def from_config(cls, config: EngineConfig) -> Self:
        return cls(
            config.models.category_classifier.model_dump(), config.reproducibility.random_seed
        )

    def fit(self, descriptions: Sequence[str], categories: Sequence[str]) -> Self:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.linear_model import LogisticRegression
        from sklearn.pipeline import Pipeline

        texts = np.asarray(descriptions, dtype=object)
        labels = np.asarray(categories, dtype=object)
        keep = (labels != UNKNOWN_CATEGORY) & np.array([bool(str(t).strip()) for t in texts])
        self.pipeline = Pipeline(
            [
                (
                    "tfidf",
                    TfidfVectorizer(
                        lowercase=True,
                        ngram_range=(1, self.params["ngram_max"]),
                        max_features=self.params["max_features"],
                        sublinear_tf=True,
                    ),
                ),
                (
                    "logreg",
                    LogisticRegression(
                        C=self.params["c"],
                        max_iter=self.params["max_iter"],
                        random_state=self.seed,
                    ),
                ),
            ]
        ).fit(texts[keep], labels[keep])
        self.metadata["n_train"] = int(keep.sum())
        return self

    @property
    def classes(self) -> list[str]:
        self._check_fitted()
        return [str(c) for c in self.pipeline.classes_]

    def _check_fitted(self) -> None:
        if self.pipeline is None:
            raise ModelUnavailableError(self.name, "model is not fitted")

    def predict_many(self, descriptions: Sequence[str]) -> tuple[list[str], np.ndarray]:
        self._check_fitted()
        proba = self.pipeline.predict_proba(np.asarray(descriptions, dtype=object))
        idx = proba.argmax(axis=1)
        classes = self.pipeline.classes_
        return [str(classes[i]) for i in idx], proba.max(axis=1)

    def predict(self, description: str) -> CategoryPrediction:
        labels, confidence = self.predict_many([description])
        return CategoryPrediction(labels[0], float(confidence[0]))

    def save(self, directory: Path) -> Path:
        self._check_fitted()
        return save_artifact(
            directory,
            self.artifact_name,
            {
                "model": self.name,
                "params": self.params,
                "seed": self.seed,
                "pipeline": self.pipeline,
                "metadata": self.metadata,
                "versions": library_versions(),
            },
        )

    @classmethod
    def load(cls, directory: Path) -> Self:
        payload = load_artifact(directory, cls.artifact_name, cls.name)
        model = cls(payload["params"], payload["seed"])
        model.pipeline = payload["pipeline"]
        model.metadata = dict(payload.get("metadata", {}))
        return model
