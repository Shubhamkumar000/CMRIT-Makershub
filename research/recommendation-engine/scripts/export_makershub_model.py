"""Train the paper's repair-time predictor on Makershub tickets and export it for the Makershub API.

M3: one LightGBM quantile regressor per level tau in {0.05, ..., 0.95} on ln(repair working hours), pinball loss
(paper eq. 2, Table III settings). M4: conformalized quantile regression (Romano et al.) on a later calibration
block, applied to each pair (tau, 1 - tau) as a constant correction in log space (the same correction MAPIE's split
CQR computes). The split is by creation time, never random: oldest 60 % train, next 15 % calibrate, newest 25 % test.

Input: the CSV from `npm run export:repair-history` (columns: ticket_id, created_at, fault_type, severity,
hour_of_day, day_of_week, is_weekend, open_ticket_count, arrivals_24h, repair_hours, observed).
Output: JSON the API's repair-model.ts walks (schema makershub-repair-model/1), plus a report on the test block.

Only resolved tickets (observed = 1) train the quantiles (as in the paper's M3); the API keeps using the
censoring-aware learned estimate until the model is trained on MIN_MODEL_TICKETS (200) resolved tickets.

Usage:
  python scripts/export_makershub_model.py repair-history.csv ../../apps/api/models/repair-time.json
  python scripts/export_makershub_model.py --synthetic 600 out.json --golden golden.json --trees 30 --leaves 7
"""

from __future__ import annotations

import argparse
import json
import math
from datetime import datetime, timezone

import lightgbm as lgb
import numpy as np
import pandas as pd

SCHEMA = "makershub-repair-model/1"
LEVELS = [round(0.05 * k, 2) for k in range(1, 20)]
FAULT_TYPES = [
    "PROJECTOR", "DISPLAY", "AUDIO", "VIDEO_CONFERENCE", "COMPUTER", "MACHINE", "NETWORK",
    "HVAC", "LIGHTING", "POWER", "FURNITURE", "DOOR", "CLEANING", "OTHER",
]
SEVERITIES = ["minor", "major", "unusable"]
FEATURES = [
    "fault_type", "severity", "hour_of_day", "day_of_week", "is_weekend", "open_ticket_count", "arrivals_24h",
]
CATEGORICAL = ["fault_type", "severity"]


def encode(df: pd.DataFrame) -> pd.DataFrame:
    x = pd.DataFrame(index=df.index)
    x["fault_type"] = pd.Categorical(df["fault_type"], categories=FAULT_TYPES).codes.astype(float)
    x["severity"] = pd.Categorical(df["severity"], categories=SEVERITIES).codes.astype(float)
    x.loc[x["fault_type"] < 0, "fault_type"] = np.nan
    x.loc[x["severity"] < 0, "severity"] = np.nan
    for col in FEATURES[2:]:
        x[col] = df[col].astype(float)
    return x[FEATURES]


def synthetic(n: int, seed: int) -> pd.DataFrame:
    """Plausible tickets for tests of the export (NOT for real use)."""
    rng = np.random.default_rng(seed)
    start = datetime(2025, 1, 1, tzinfo=timezone.utc).timestamp()
    created = np.sort(start + rng.uniform(0, 365 * 86400, n))
    types = rng.choice(FAULT_TYPES, n)
    sev = rng.choice(SEVERITIES, n, p=[0.3, 0.5, 0.2])
    base = {t: 0.5 + i * 0.25 for i, t in enumerate(FAULT_TYPES)}
    log_h = np.array([math.log(base[t]) for t in types]) + np.where(sev == "unusable", 0.4, 0.0) + rng.normal(0, 0.8, n)
    ts = pd.to_datetime(created, unit="s", utc=True).tz_convert("Asia/Kolkata")
    return pd.DataFrame(
        {
            "ticket_id": [f"TKT-{i:05d}" for i in range(n)],
            "created_at": ts.tz_convert("UTC").strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "fault_type": types,
            "severity": sev,
            "hour_of_day": ts.hour,
            "day_of_week": ts.dayofweek,
            "is_weekend": (ts.dayofweek >= 5).astype(int),
            "open_ticket_count": rng.integers(0, 12, n),
            "arrivals_24h": rng.integers(0, 6, n),
            "repair_hours": np.exp(log_h),
            "observed": 1,
        }
    )


def dump_trees(booster: lgb.Booster) -> list[dict]:
    trees = []
    for info in booster.dump_model()["tree_info"]:
        feature, threshold, categorical, default_left, missing, left, right, leaf = [], [], [], [], [], [], [], []

        def visit(node: dict) -> int:
            if "leaf_index" in node or "leaf_value" in node and "split_index" not in node:
                leaf.append(node["leaf_value"])
                return ~(len(leaf) - 1)
            idx = len(feature)
            feature.append(node["split_feature"])
            if node["decision_type"] == "==":
                threshold.append([int(v) for v in str(node["threshold"]).split("||")])
                categorical.append(True)
            else:
                threshold.append(float(node["threshold"]))
                categorical.append(False)
            default_left.append(bool(node["default_left"]))
            missing.append({"None": "none", "Zero": "zero", "NaN": "nan"}[node.get("missing_type", "None")])
            left.append(0)
            right.append(0)
            left[idx] = visit(node["left_child"])
            right[idx] = visit(node["right_child"])
            return idx

        structure = info["tree_structure"]
        if "split_index" not in structure:
            leaf.append(structure["leaf_value"])
        else:
            visit(structure)
        trees.append(
            {
                "feature": feature,
                "threshold": threshold,
                "categorical": categorical,
                "defaultLeft": default_left,
                "missing": missing,
                "left": left,
                "right": right,
                "leaf": leaf,
            }
        )
    return trees


def conformal(cal_q: np.ndarray, y_log: np.ndarray) -> list[dict]:
    """Split CQR per (tau, 1 - tau): correction = the ceil((n+1)(1-alpha))/n quantile of max(lo - y, y - hi)."""
    out = []
    n = len(y_log)
    for i, tau in enumerate(LEVELS):
        if tau >= 0.5:
            break
        j = len(LEVELS) - 1 - i
        alpha = 2 * tau
        scores = np.maximum(cal_q[:, i] - y_log, y_log - cal_q[:, j])
        level = min(1.0, math.ceil((n + 1) * (1 - alpha)) / n)
        out.append({"lower": i, "upper": j, "correction": float(np.quantile(scores, level, method="higher"))})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("data", nargs="?", help="repair-history CSV")
    ap.add_argument("out")
    ap.add_argument("--synthetic", type=int, default=0)
    ap.add_argument("--golden", default="")
    ap.add_argument("--trees", type=int, default=400)
    ap.add_argument("--leaves", type=int, default=31)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    df = synthetic(args.synthetic, args.seed) if args.synthetic else pd.read_csv(args.data)
    df = df[df["observed"] == 1].sort_values("created_at").reset_index(drop=True)
    n = len(df)
    if n < 20:
        raise SystemExit(f"Only {n} resolved tickets; too few to train.")
    n_train, n_cal = int(n * 0.60), int(n * 0.15)
    x = encode(df)
    y = np.log(np.maximum(df["repair_hours"].to_numpy(dtype=float), 0.01))
    train, cal, test = slice(0, n_train), slice(n_train, n_train + n_cal), slice(n_train + n_cal, n)

    models, boosters = [], []
    for tau in LEVELS:
        reg = lgb.LGBMRegressor(
            objective="quantile", alpha=tau, n_estimators=args.trees, learning_rate=0.05, num_leaves=args.leaves,
            min_child_samples=min(40, max(5, n_train // 20)), random_state=args.seed, deterministic=True,
            force_row_wise=True, n_jobs=1, verbose=-1,
        )
        reg.fit(x.iloc[train], y[train], categorical_feature=CATEGORICAL)
        boosters.append(reg)
        models.append({"trees": dump_trees(reg.booster_)})

    def predict(rows: pd.DataFrame) -> np.ndarray:
        return np.column_stack([b.predict(rows) for b in boosters])

    corrections = conformal(predict(x.iloc[cal]), y[cal])
    q_test = predict(x.iloc[test])
    for c in corrections:
        q_test[:, c["lower"]] -= c["correction"]
        q_test[:, c["upper"]] += c["correction"]
    q_test.sort(axis=1)
    coverage = float(np.mean((q_test[:, 0] <= y[test]) & (y[test] <= q_test[:, -1])))

    artifact = {
        "schema": SCHEMA,
        "version": f"lgbm-cqr-{datetime.now(timezone.utc).strftime('%Y%m%d')}-n{n_train}",
        "trainedOn": int(n_train),
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "levels": LEVELS,
        "features": FEATURES,
        "categories": {"fault_type": FAULT_TYPES, "severity": SEVERITIES},
        "models": models,
        "conformal": corrections,
        "report": {"tickets": n, "train": n_train, "calibration": n_cal, "test": n - n_train - n_cal, "test_coverage_90": coverage},
    }
    with open(args.out, "w") as fh:
        json.dump(artifact, fh)
    print(f"wrote {args.out}: trained on {n_train}, test coverage of the 90% interval {coverage:.3f}")

    if args.golden:
        sample = df.iloc[: min(300, n)]
        raw = predict(encode(sample))
        golden = [
            {
                "features": {
                    "faultType": r.fault_type,
                    "severity": r.severity,
                    "reportedAt": r.created_at,
                    "openTickets": int(r.open_ticket_count),
                    "arrivals24h": int(r.arrivals_24h),
                },
                "raw": [float(v) for v in raw[i]],
            }
            for i, r in enumerate(sample.itertuples())
        ]
        with open(args.golden, "w") as fh:
            json.dump(golden, fh)
        print(f"wrote {args.golden}: {len(golden)} rows")


if __name__ == "__main__":
    main()
