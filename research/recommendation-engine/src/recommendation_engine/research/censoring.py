"""Censoring experiment for M6 (administrative censoring at the training cut-off).

At deployment time the most recent tickets are still open. This experiment reproduces that: every
training ticket whose repair had not finished by the END of the training period is censored at
that cut-off (``observed = 0``, duration = cut-off - creation). We then compare, on the same fully
observed test tickets:

* complete-case models that simply drop the still-open tickets (M1-CC, M3-CC);
* the censoring-aware random survival forest (M6), which keeps them as right-censored;
* reference models trained with the FULL (future) durations (M3-full, M6-full), which are not
  available in practice and bound what better censoring handling could achieve.

The decision-relevant symptom of ignoring censoring is optimism: over-estimated P(T <= h).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.baseline import PerCategoryBaseline
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.preprocessing import TabularEncoder
from recommendation_engine.prediction.survival_model import RandomSurvivalForestModel
from recommendation_engine.research.benchmark import (
    LEVELS_19,
    chronological_split,
    log_time_grid,
    snap_up,
)
from recommendation_engine.research.datasets import TicketDataset, group_rare_levels
from recommendation_engine.research.stats import (
    bootstrap_indices,
    harrell_c_uncensored,
    mean_ci,
    statistic_ci,
)


def administrative_censoring(
    train: pd.DataFrame, group_column: str | None
) -> tuple[np.ndarray, np.ndarray]:
    """Durations and event flags as they would have been known at the end of training."""
    groups = train[group_column] if group_column else pd.Series("all", index=train.index)
    cutoff = train.groupby(groups)["created_at"].transform("max")
    finished = train["created_at"] + pd.to_timedelta(train["repair_hours"], unit="h")
    observed = (finished <= cutoff).to_numpy()
    known = np.where(
        observed,
        train["repair_hours"].to_numpy(dtype=float),
        (cutoff - train["created_at"]).dt.total_seconds().to_numpy() / 3600.0,
    )
    return np.maximum(known, 1e-3), observed.astype(int)


def _scores(dists, y: np.ndarray, horizons: list[float], idx: np.ndarray) -> dict[str, Any]:
    q = np.array([[d.quantile(t) for t in (0.05, 0.5, 0.95)] for d in dists])
    out: dict[str, Any] = {
        "coverage_90": mean_ci(((y >= q[:, 0]) & (y <= q[:, 2])).astype(float), idx),
        "median_log_ratio": mean_ci(np.log(q[:, 1] / y), idx),
    }
    med = q[:, 1]
    out["c_index"] = statistic_ci(lambda r: harrell_c_uncensored(y[r], med[r]), idx[:200], len(y))
    out["readiness"] = {}
    for h in horizons:
        p = np.array([d.cdf(h) for d in dists])
        outcome = (y <= h).astype(float)
        out["readiness"][f"{h:g}"] = {
            "mean_predicted": float(p.mean()),
            "observed_rate": float(outcome.mean()),
            "optimism": mean_ci(p - outcome, idx),
            "brier": mean_ci((p - outcome) ** 2, idx),
        }
    return out


def run_censoring_experiment(
    ds: TicketDataset,
    cfg: EngineConfig,
    out_dir: Path,
    *,
    horizons: list[float],
    group_column: str | None = None,
    rare_min: int = 20,
    rsf_max_train: int = 4000,
    n_boot: int = 500,
) -> dict[str, Any]:
    seed = cfg.reproducibility.random_seed
    levels = LEVELS_19
    split = chronological_split(ds.frame, group_column=group_column)
    frames = [split.train, split.calibration, split.test]
    group_rare_levels(split.train, frames, ds.categorical, rare_min)
    cols = ds.feature_columns
    X_tr = split.train[cols].reset_index(drop=True)
    X_te = split.test[cols].reset_index(drop=True)
    y_full = split.train["repair_hours"].to_numpy(dtype=float)
    y_te = split.test["repair_hours"].to_numpy(dtype=float)
    y_known, observed = administrative_censoring(split.train.reset_index(drop=True), group_column)
    cc = observed == 1

    m3_params = {
        "n_estimators": 400,
        "learning_rate": 0.05,
        "num_leaves": 31,
        "min_child_samples": 40,
    }
    rsf_params = {
        "n_estimators": 100,
        "min_samples_leaf": 20,
        "max_depth": 10,
        "time_resolution_hours": 1e-4,
    }

    def lgbm(X: pd.DataFrame, y: np.ndarray) -> LightGBMQuantileModel:
        model = LightGBMQuantileModel(
            levels,
            TabularEncoder(ds.categorical, ds.numeric),
            seed=seed,
            min_repair_hours=cfg.prediction.min_repair_hours,
            params=m3_params,
        )
        return model.fit(X, y)

    rng = np.random.default_rng(seed)
    rows = np.sort(rng.choice(len(X_tr), size=min(rsf_max_train, len(X_tr)), replace=False))
    grid = log_time_grid(y_full, 64)

    def rsf(y: np.ndarray, events: np.ndarray) -> RandomSurvivalForestModel:
        model = RandomSurvivalForestModel(
            levels,
            TabularEncoder(ds.categorical, ds.numeric),
            seed=seed,
            min_repair_hours=cfg.prediction.min_repair_hours,
            params=rsf_params,
        )
        return model.fit(
            X_tr.iloc[rows].reset_index(drop=True), snap_up(y[rows], grid), events[rows]
        )

    models = {
        "M1-CC (drops open tickets)": PerCategoryBaseline(levels, 20)
        .fit(X_tr.loc[cc, ["category"]], y_known[cc])
        .predict_frame(X_te[["category"]]),
        "M3-CC (drops open tickets)": lgbm(
            X_tr.loc[cc].reset_index(drop=True), y_known[cc]
        ).predict_frame(X_te),
        "M6 (censoring-aware)": rsf(y_known, observed).predict_frame(X_te),
        "M3-full (oracle labels)": lgbm(X_tr, y_full).predict_frame(X_te),
        "M6-full (oracle labels)": rsf(y_full, np.ones(len(y_full), dtype=int)).predict_frame(X_te),
    }
    idx = bootstrap_indices(len(y_te), n_boot, seed)
    report = {
        "dataset": ds.name,
        "censoring": {
            "training_tickets": int(len(observed)),
            "censored_at_cutoff": int((observed == 0).sum()),
            "censored_share": float((observed == 0).mean()),
            "rsf_training_subsample": int(len(rows)),
            "rsf_subsample_censored_share": float((observed[rows] == 0).mean()),
            "definition": "training tickets unresolved at the last training creation time "
            "(per group) are right-censored at that time",
        },
        "results": {name: _scores(d, y_te, horizons, idx) for name, d in models.items()},
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"censoring_{ds.name}.json").write_text(json.dumps(report, indent=2, default=str))
    return report
