"""Evaluation metrics. Pure functions; nothing here fabricates a value.

A metric that cannot be computed from the available data is reported as :data:`NOT_AVAILABLE`
(with a reason), never as a placeholder number.

Censoring conventions (``observed = 0`` means the true repair time exceeds the recorded one):

* Quantile metrics (pinball, MAE, coverage, width) use resolved tickets only. The number of
  censored tickets excluded is reported alongside.
* Readiness Brier score at horizon ``h`` uses every ticket whose outcome "repaired within h"
  is KNOWN: resolved tickets, plus censored tickets whose recorded time is already >= h
  (they certainly were not repaired within h). Censored tickets with recorded time < h are
  excluded.
* The C-index uses all tickets, handling censoring (Harrell's concordance).
"""

from __future__ import annotations

from typing import Any

import numpy as np

NOT_AVAILABLE = "NOT AVAILABLE"


def pinball_loss(y: np.ndarray, q: np.ndarray, tau: float) -> float:
    """Mean quantile (pinball) loss of predictions ``q`` at level ``tau``."""
    diff = np.asarray(y, dtype=float) - np.asarray(q, dtype=float)
    return float(np.mean(np.maximum(tau * diff, (tau - 1.0) * diff)))


def mean_absolute_error(y: np.ndarray, prediction: np.ndarray) -> float:
    return float(np.mean(np.abs(np.asarray(y, dtype=float) - np.asarray(prediction, dtype=float))))


def interval_coverage(y: np.ndarray, lower: np.ndarray, upper: np.ndarray) -> float:
    y = np.asarray(y, dtype=float)
    return float(np.mean((y >= lower) & (y <= upper)))


def interval_width(lower: np.ndarray, upper: np.ndarray) -> float:
    return float(np.mean(np.asarray(upper, dtype=float) - np.asarray(lower, dtype=float)))


def readiness_outcomes(
    durations: np.ndarray, observed: np.ndarray, horizon: float
) -> tuple[np.ndarray, np.ndarray]:
    """``(outcome, known)``: outcome 1 = repaired within ``horizon``; ``known`` = usable rows."""
    t = np.asarray(durations, dtype=float)
    obs = np.asarray(observed) == 1
    outcome = (obs & (t <= horizon)).astype(float)
    known = obs | (t >= horizon)
    return outcome, known


def brier_score(probabilities: np.ndarray, outcomes: np.ndarray) -> float:
    p = np.asarray(probabilities, dtype=float)
    return float(np.mean((p - np.asarray(outcomes, dtype=float)) ** 2))


def concordance_index(durations: np.ndarray, observed: np.ndarray, risk: np.ndarray) -> float | str:
    """Harrell's C-index (higher risk = shorter repair). NOT AVAILABLE without scikit-survival
    or without at least one comparable pair."""
    try:
        from sksurv.metrics import concordance_index_censored
    except ImportError:
        return NOT_AVAILABLE
    events = np.asarray(observed) == 1
    if events.sum() == 0:
        return NOT_AVAILABLE
    try:
        return float(
            concordance_index_censored(events, np.asarray(durations, dtype=float), risk)[0]
        )
    except (ValueError, ZeroDivisionError):
        return NOT_AVAILABLE


def reliability_curve(
    probabilities: np.ndarray, outcomes: np.ndarray, bins: int = 10
) -> list[dict[str, Any]]:
    """Mean predicted vs observed frequency per probability bin (bins with no rows omitted)."""
    p = np.asarray(probabilities, dtype=float)
    o = np.asarray(outcomes, dtype=float)
    edges = np.linspace(0.0, 1.0, bins + 1)
    idx = np.clip(np.digitize(p, edges[1:-1]), 0, bins - 1)
    curve = []
    for b in range(bins):
        mask = idx == b
        if mask.any():
            curve.append(
                {
                    "bin": [float(edges[b]), float(edges[b + 1])],
                    "mean_predicted": float(p[mask].mean()),
                    "observed_frequency": float(o[mask].mean()),
                    "n": int(mask.sum()),
                }
            )
    return curve


def classification_metrics(y_true: list[str], y_pred: list[str]) -> dict[str, float]:
    from sklearn.metrics import accuracy_score, f1_score

    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_f1": float(f1_score(y_true, y_pred, average="macro", zero_division=0)),
    }
