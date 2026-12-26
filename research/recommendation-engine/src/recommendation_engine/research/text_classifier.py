"""M7 on naturally written work-order text (FMUCD WODescription -> building system).

Chronological split within each university (oldest 60 % train, newest 25 % test; the middle block
is unused here). Reports accuracy, macro-F1, a majority-class reference, and the share/accuracy of
predictions that reach the engine's confidence threshold for filling a missing category.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np

from recommendation_engine.config import EngineConfig
from recommendation_engine.evaluation.metrics import classification_metrics
from recommendation_engine.prediction.category_classifier import CategoryClassifier
from recommendation_engine.research.benchmark import chronological_split
from recommendation_engine.research.datasets import TicketDataset
from recommendation_engine.research.stats import bootstrap_indices, mean_ci

EXCLUDED_LABELS = {"MISSING", "Unclassified", "General"}


def run_classifier_experiment(
    ds: TicketDataset, cfg: EngineConfig, out_dir: Path
) -> dict[str, Any]:
    frame = ds.frame[
        ~ds.frame["category"].isin(EXCLUDED_LABELS) & (ds.frame["description"].str.strip() != "")
    ]
    split = chronological_split(frame, group_column="university")
    clf = CategoryClassifier.from_config(cfg).fit(
        split.train["description"].tolist(), split.train["category"].tolist()
    )
    texts = split.test["description"].tolist()
    truth = np.array(split.test["category"].tolist(), dtype=object)
    predicted_labels, confidence = clf.predict_many(texts)
    predicted = np.array(predicted_labels, dtype=object)
    correct = np.asarray(predicted == truth, dtype=float)
    idx = bootstrap_indices(len(truth), 500, cfg.reproducibility.random_seed)
    threshold = cfg.classifier.min_confidence
    confident = confidence >= threshold
    majority = split.train["category"].value_counts().idxmax()
    per_class = {
        label: {
            "n_test": int((truth == label).sum()),
            "recall": float(correct[truth == label].mean()) if (truth == label).any() else None,
        }
        for label in sorted(set(truth))
    }
    report = {
        "dataset": "D2 (FMUCD unplanned work orders, U1/U9/U10)",
        "labels": sorted(set(split.train["category"])),
        "excluded_labels": sorted(EXCLUDED_LABELS),
        "n_train": int(len(split.train)),
        "n_test": int(len(truth)),
        "results": {
            **classification_metrics(list(truth), list(predicted)),
            "accuracy_ci": mean_ci(correct, idx),
            "majority_class": majority,
            "majority_class_accuracy": float(np.mean(truth == majority)),
            "min_confidence": threshold,
            "share_above_threshold": float(confident.mean()),
            "accuracy_above_threshold": float(correct[confident].mean()),
            "accuracy_below_threshold": float(correct[~confident].mean()),
        },
        "per_class": per_class,
        "params": clf.params,
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "classifier_D2.json").write_text(json.dumps(report, indent=2))
    return report
