"""Evaluate the saved model artifacts on the temporal TEST split.

    python scripts/evaluate_models.py [--config path.toml] [--no-plots]

Writes results/metrics.json, results/metrics.md, results/decision_tree_rules.txt and
results/plots/. Models without an artifact are reported as NOT AVAILABLE (never estimated).
"""

from __future__ import annotations

import argparse
from pathlib import Path

from recommendation_engine.config import load_config
from recommendation_engine.utils.logging import configure_logging


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("--config", type=Path)
    parser.add_argument("--no-plots", action="store_true")
    parser.add_argument("--log-level", default="WARNING")
    args = parser.parse_args(argv)
    configure_logging(args.log_level)

    from recommendation_engine.evaluation.evaluate import evaluate_saved_models

    config = load_config(args.config)
    evaluate_saved_models(config, make_plots=not args.no_plots)
    print((config.results_dir / "metrics.md").read_text())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
