"""Reproduce every experiment reported in the paper.

    python scripts/run_paper_experiments.py stage1 --dataset d1 --path <incident_event_log.csv>
    python scripts/run_paper_experiments.py stage1 --dataset d2 --path ~/Downloads/fmucd/FMUCD.csv
    python scripts/run_paper_experiments.py censoring --dataset d1 --path ...
    python scripts/run_paper_experiments.py classifier --path ~/Downloads/fmucd/FMUCD.csv
    python scripts/run_paper_experiments.py simulation [--quick]

Outputs go to results/paper/. Seeds come from config/engine.toml ([reproducibility].random_seed).
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from pathlib import Path

from recommendation_engine.config import load_config

D1_HORIZONS = [1.0, 4.0, 8.0, 24.0, 72.0]
D2_HORIZONS = [4.0, 24.0, 72.0, 168.0]


def _load(dataset: str, path: Path):
    from recommendation_engine.research.datasets import load_d1, load_d2

    return load_d1(path) if dataset == "d1" else load_d2(path)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("experiment", choices=["stage1", "censoring", "classifier", "simulation"])
    parser.add_argument("--dataset", choices=["d1", "d2"], default="d2")
    parser.add_argument("--path", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--quick", action="store_true", help="small run for smoke testing")
    args = parser.parse_args(argv)
    logging.disable(logging.INFO)

    cfg = load_config()
    out = args.out or cfg.resolve_path(Path("results/paper"))
    start = time.time()

    if args.experiment == "stage1":
        from recommendation_engine.research.benchmark import run_stage1

        ds = _load(args.dataset, args.path.expanduser())
        horizons = D1_HORIZONS if args.dataset == "d1" else D2_HORIZONS
        report = run_stage1(
            ds,
            cfg,
            out,
            horizons=horizons,
            n_boot=200 if args.quick else (1000 if args.dataset == "d1" else 500),
            rare_min=20 if args.dataset == "d1" else 100,
            group_column="university" if args.dataset == "d2" else None,
        )
        print(json.dumps(report["split"], indent=1))
        print("fit seconds:", report["fit_seconds"])
    elif args.experiment == "censoring":
        from recommendation_engine.research.censoring import run_censoring_experiment

        ds = _load(args.dataset, args.path.expanduser())
        report = run_censoring_experiment(
            ds,
            cfg,
            out,
            horizons=D1_HORIZONS if args.dataset == "d1" else D2_HORIZONS,
            group_column="university" if args.dataset == "d2" else None,
        )
        print(json.dumps(report["censoring"], indent=1))
    elif args.experiment == "classifier":
        from recommendation_engine.research.text_classifier import run_classifier_experiment

        ds = _load("d2", args.path.expanduser())
        report = run_classifier_experiment(ds, cfg, out)
        print(json.dumps(report["results"], indent=1))
    else:
        from recommendation_engine.research.simulation import run_simulation_study

        report = run_simulation_study(cfg, out, quick=args.quick)
        print(json.dumps(report.get("summary", {}), indent=1)[:4000])
    print(f"done in {time.time() - start:.0f}s -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
