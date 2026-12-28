"""Stage-1 benchmark on a real ticket dataset (RQ1).

Protocol (identical for every model, so results are directly comparable):

1. Chronological split by creation time: oldest 60 % train, next 15 % calibration, newest 25 %
   test. Rare categorical levels (< ``rare_min`` training occurrences) are mapped to OTHER using
   TRAINING counts only.
2. Models M1, M2, M3, M5 and M6 are fitted on the training block; M4 (conformalized quantile
   regression via MAPIE) is fitted on the calibration block for M3.
3. All models are scored on the same test tickets. Every metric is reported with a percentile
   bootstrap 95 % CI over test tickets, and paired bootstrap differences against M1 and M3+M4.

Durations are in hours. The Brier skill score uses the training-period base rate
P_train(T <= h) as the reference forecast.
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from recommendation_engine.config import EngineConfig
from recommendation_engine.prediction.base import RepairTimeDistribution, RepairTimeModel
from recommendation_engine.prediction.baseline import PerCategoryBaseline
from recommendation_engine.prediction.conformal import MapieConformalCalibrator, symmetric_pairs
from recommendation_engine.prediction.decision_tree import DecisionTreeModel
from recommendation_engine.prediction.distribution import (
    LogNormalDistribution,
    SurvivalStepDistribution,
    numerical_crps,
)
from recommendation_engine.prediction.lightgbm_quantile import LightGBMQuantileModel
from recommendation_engine.prediction.ngboost_model import NGBoostModel
from recommendation_engine.prediction.preprocessing import TabularEncoder
from recommendation_engine.prediction.survival_model import RandomSurvivalForestModel
from recommendation_engine.research.datasets import TicketDataset, group_rare_levels
from recommendation_engine.research.stats import (
    bootstrap_indices,
    harrell_c_uncensored,
    mean_ci,
    statistic_ci,
)

LEVELS_19 = [round(0.05 * k, 2) for k in range(1, 20)]
MODEL_LABELS = {
    "M1": "Per-category quantiles",
    "M2": "Shallow regression tree",
    "M3": "LightGBM quantile",
    "M3+M4": "LightGBM + conformal (CQR)",
    "M5": "NGBoost (log-normal)",
    "M6": "Random survival forest",
}


@dataclass
class Split:
    train: pd.DataFrame
    calibration: pd.DataFrame
    test: pd.DataFrame


def chronological_split(
    frame: pd.DataFrame, fractions=(0.60, 0.15, 0.25), group_column: str | None = None
) -> Split:
    """Oldest/next/newest blocks by ``created_at``; within each group if ``group_column``."""
    if group_column is not None:
        parts = [chronological_split(g, fractions) for _, g in frame.groupby(group_column)]
        return Split(
            *(
                pd.concat([getattr(p, name) for p in parts]).sort_values(
                    ["created_at", "ticket_id"], kind="mergesort"
                )
                for name in ("train", "calibration", "test")
            )
        )
    ordered = frame.sort_values(["created_at", "ticket_id"], kind="mergesort").reset_index(
        drop=True
    )
    n = len(ordered)
    a = int(np.floor(fractions[0] * n))
    b = a + int(np.floor(fractions[1] * n))
    return Split(ordered.iloc[:a].copy(), ordered.iloc[a:b].copy(), ordered.iloc[b:].copy())


def log_time_grid(durations: np.ndarray, n_points: int) -> np.ndarray:
    lo = max(float(np.min(durations)), 0.01)
    hi = float(np.max(durations))
    return np.geomspace(lo, hi, n_points)


def snap_up(durations: np.ndarray, grid: np.ndarray) -> np.ndarray:
    """Round each duration UP to the next grid point (conservative discretisation for RSF)."""
    idx = np.clip(np.searchsorted(grid, durations, side="left"), 0, len(grid) - 1)
    return grid[idx]


# =========================================================================== per-ticket scores


def per_ticket_scores(
    dists: list[RepairTimeDistribution],
    y: np.ndarray,
    levels: list[float],
    horizons: list[float],
) -> dict[str, np.ndarray]:
    q = np.array([[d.quantile(t) for t in levels] for d in dists])
    q = np.maximum.accumulate(q, axis=1)
    col = {round(t, 2): i for i, t in enumerate(levels)}
    out: dict[str, np.ndarray] = {}
    pin = np.zeros_like(q)
    for j, tau in enumerate(levels):
        diff = y - q[:, j]
        pin[:, j] = np.maximum(tau * diff, (tau - 1.0) * diff)
    out["pinball_mean"] = pin.mean(axis=1)
    out["abs_err_median"] = np.abs(y - q[:, col[0.5]])
    out["median_pred"] = q[:, col[0.5]]
    for lower, upper, conf in symmetric_pairs(levels):
        if round(conf, 2) not in (0.9, 0.8, 0.5):
            continue
        lo, hi = q[:, col[round(lower, 2)]], q[:, col[round(upper, 2)]]
        tag = f"{round(conf * 100):d}"
        out[f"cover_{tag}"] = ((y >= lo) & (y <= hi)).astype(float)
        out[f"width_{tag}"] = hi - lo
    for h in horizons:
        p = np.array([d.cdf(h) for d in dists])
        outcome = (y <= h).astype(float)
        out[f"prob_{h:g}"] = p
        out[f"brier_{h:g}"] = (p - outcome) ** 2
    lognormal = [d for d in dists if isinstance(d, LogNormalDistribution)]
    if len(lognormal) == len(dists):
        out["crps"] = np.array([d.crps(float(t)) for d, t in zip(lognormal, y, strict=True)])
    elif any(
        isinstance(d, SurvivalStepDistribution) and d.max_identified_level < 0.999 for d in dists
    ):
        out["crps"] = np.full(len(y), np.nan)
    else:
        upper = float(max(2.0 * np.max(y), 500.0))
        out["crps"] = np.array(
            [numerical_crps(d, float(t), upper=upper) for d, t in zip(dists, y, strict=True)]
        )
    return out


def summarise(
    scores: dict[str, np.ndarray],
    y: np.ndarray,
    horizons: list[float],
    base_rates: dict[float, float],
    idx: np.ndarray,
    c_index_boot: int,
) -> dict[str, Any]:
    res: dict[str, Any] = {}
    for key in ("pinball_mean", "abs_err_median", "crps"):
        if np.all(np.isnan(scores[key])):
            res[key] = "NOT AVAILABLE"
        else:
            res[key] = mean_ci(scores[key], idx)
    abs_err = scores["abs_err_median"]
    res["median_abs_err"] = statistic_ci(lambda rows: float(np.median(abs_err[rows])), idx, len(y))
    for tag in ("90", "80", "50"):
        if f"cover_{tag}" in scores:
            res[f"coverage_{tag}"] = mean_ci(scores[f"cover_{tag}"], idx)
            res[f"width_{tag}"] = mean_ci(scores[f"width_{tag}"], idx)
    res["brier"] = {}
    for h in horizons:
        outcome = (y <= h).astype(float)
        b = scores[f"brier_{h:g}"]
        ref = (base_rates[h] - outcome) ** 2

        def bss(rows: np.ndarray, b=b, ref=ref) -> float:
            return 1.0 - float(b[rows].mean()) / float(ref[rows].mean())

        res["brier"][f"{h:g}"] = {
            "brier": mean_ci(b, idx),
            "reference_brier": float(ref.mean()),
            "base_rate_train": base_rates[h],
            "event_rate_test": float(outcome.mean()),
            "skill": statistic_ci(bss, idx, len(y)),
        }
    median_pred = scores["median_pred"]
    sub = idx[:c_index_boot]
    res["c_index"] = statistic_ci(
        lambda rows: harrell_c_uncensored(y[rows], median_pred[rows]), sub, len(y)
    )
    return res


def paired_differences(
    a: dict[str, np.ndarray], b: dict[str, np.ndarray], idx: np.ndarray
) -> dict[str, Any]:
    """Mean (A - B) with paired bootstrap CI for per-ticket losses; negative favours A."""
    out = {}
    for key in ("pinball_mean", "crps", "abs_err_median"):
        if np.any(np.isnan(a[key])) or np.any(np.isnan(b[key])):
            continue
        out[key] = mean_ci(a[key] - b[key], idx)
    return out


# =========================================================================== runner


def run_stage1(
    ds: TicketDataset,
    cfg: EngineConfig,
    out_dir: Path,
    *,
    horizons: list[float],
    levels: list[float] | None = None,
    n_boot: int = 1000,
    c_index_boot: int = 200,
    rare_min: int = 20,
    rsf_max_train: int = 4000,
    rsf_grid_points: int = 64,
    model_params: dict[str, dict[str, Any]] | None = None,
    group_column: str | None = None,
) -> dict[str, Any]:
    levels = levels or LEVELS_19
    seed = cfg.reproducibility.random_seed
    floor = cfg.prediction.min_repair_hours
    params: dict[str, dict[str, Any]] = {
        "M2": {"max_depth": 3, "min_samples_leaf": 50},
        "M3": {
            "n_estimators": 400,
            "learning_rate": 0.05,
            "num_leaves": 31,
            "min_child_samples": 40,
        },
        "M5": {"n_estimators": 500, "learning_rate": 0.03, "minibatch_frac": 1.0},
        "M6": {
            "n_estimators": 100,
            "min_samples_leaf": 20,
            "max_depth": 10,
            "time_resolution_hours": 1e-4,
        },
    }
    for k, v in (model_params or {}).items():
        params[k].update(v)

    split = chronological_split(ds.frame, group_column=group_column)
    frames = [split.train, split.calibration, split.test]
    group_rare_levels(split.train, frames, ds.categorical, rare_min)
    cols = ds.feature_columns
    X_tr, X_cal, X_te = (f[cols].reset_index(drop=True) for f in frames)
    y_tr, y_cal, y_te = (f["repair_hours"].to_numpy(dtype=float) for f in frames)

    def encoder() -> TabularEncoder:
        return TabularEncoder(ds.categorical, ds.numeric)

    timings: dict[str, float] = {}
    dists: dict[str, list[RepairTimeDistribution]] = {}

    t0 = time.perf_counter()
    m1 = PerCategoryBaseline(levels, min_category_samples=20).fit(X_tr[["category"]], y_tr)
    dists["M1"] = m1.predict_frame(X_te[["category"]])
    timings["M1"] = time.perf_counter() - t0

    def fit(name: str, cls: Callable[..., RepairTimeModel], X: pd.DataFrame, y: np.ndarray) -> Any:
        t = time.perf_counter()
        model = cls(levels, encoder(), seed=seed, min_repair_hours=floor, params=params[name])
        model.fit(X, y)
        timings[name] = time.perf_counter() - t
        return model

    m2 = fit("M2", DecisionTreeModel, X_tr, y_tr)
    dists["M2"] = m2.predict_frame(X_te)
    m3 = fit("M3", LightGBMQuantileModel, X_tr, y_tr)
    dists["M3"] = m3.predict_frame(X_te)
    t = time.perf_counter()
    m4 = MapieConformalCalibrator.fit(m3, X_cal, y_cal)
    timings["M4"] = time.perf_counter() - t
    raw_log_q = m3.predict_log_quantiles(X_te)
    from recommendation_engine.prediction.distribution import InterpolatedQuantileDistribution

    dists["M3+M4"] = [
        InterpolatedQuantileDistribution(levels, np.exp(m4.calibrate_log_quantiles(row)))
        for row in raw_log_q
    ]
    m5 = fit("M5", NGBoostModel, X_tr, y_tr)
    dists["M5"] = m5.predict_frame(X_te)

    rng = np.random.default_rng(seed)
    rsf_rows = np.sort(rng.choice(len(X_tr), size=min(rsf_max_train, len(X_tr)), replace=False))
    grid = log_time_grid(y_tr, rsf_grid_points)
    m6 = fit(
        "M6",
        RandomSurvivalForestModel,
        X_tr.iloc[rsf_rows].reset_index(drop=True),
        snap_up(y_tr[rsf_rows], grid),
    )
    dists["M6"] = m6.predict_frame(X_te)

    base_rates = {h: float(np.mean(y_tr <= h)) for h in horizons}
    idx = bootstrap_indices(len(y_te), n_boot, seed)
    scores = {k: per_ticket_scores(v, y_te, levels, horizons) for k, v in dists.items()}
    summary = {
        k: summarise(v, y_te, horizons, base_rates, idx, c_index_boot) for k, v in scores.items()
    }
    paired = {
        "vs_M1": {k: paired_differences(scores[k], scores["M1"], idx) for k in scores if k != "M1"},
        "vs_M3+M4": {
            k: paired_differences(scores[k], scores["M3+M4"], idx) for k in scores if k != "M3+M4"
        },
    }

    def describe(f: pd.DataFrame) -> dict[str, Any]:
        return {
            "n": len(f),
            "from": str(f["created_at"].min()),
            "to": str(f["created_at"].max()),
            "median_hours": float(f["repair_hours"].median()),
        }

    report = {
        "dataset": ds.name,
        "notes": ds.notes,
        "protocol": {
            "split": "chronological 60/15/25 by created_at",
            "quantile_levels": levels,
            "horizons_hours": horizons,
            "bootstrap_resamples": n_boot,
            "c_index_bootstrap_resamples": c_index_boot,
            "rare_level_min_count_train": rare_min,
            "categorical_features": ds.categorical,
            "numeric_features": ds.numeric,
            "seed": seed,
            "model_params": params,
            "rsf_training_subsample": int(len(rsf_rows)),
            "rsf_time_grid_points": rsf_grid_points,
        },
        "split": {
            "train": describe(split.train),
            "calibration": describe(split.calibration),
            "test": describe(split.test),
        },
        "calibration_coverage_on_calibration_block": m4.metadata["calibration_coverage"],
        "results": summary,
        "paired": paired,
        "fit_seconds": {k: round(v, 2) for k, v in timings.items()},
        "decision_tree_rules": m2.rules(),
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"stage1_{ds.name}.json").write_text(json.dumps(report, indent=2, default=str))
    quantile_matrix = {
        m: np.maximum.accumulate(
            np.array([[d.quantile(t) for t in levels] for d in dists[m]]), axis=1
        )
        for m in ("M3", "M3+M4", "M1")
    }
    test_export = split.test.reset_index(drop=True)[
        ["ticket_id", "created_at", "repair_hours", *cols]
    ]
    test_export.to_pickle(out_dir / f"stage1_{ds.name}_test_tickets.pkl")
    quantile_arrays: dict[str, Any] = {"levels": np.array(levels)}
    quantile_arrays.update({m.replace("+", "_"): q for m, q in quantile_matrix.items()})
    np.savez_compressed(out_dir / f"stage1_{ds.name}_test_quantiles.npz", **quantile_arrays)
    score_arrays: dict[str, Any] = {"y_test": y_te}
    score_arrays.update({f"{m}__{k}": v for m, s in scores.items() for k, v in s.items()})
    np.savez_compressed(out_dir / f"stage1_{ds.name}_scores.npz", **score_arrays)
    return report
