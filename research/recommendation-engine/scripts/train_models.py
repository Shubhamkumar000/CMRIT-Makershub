"""Train every model on the configured data and write metrics.

    python scripts/train_models.py [--config path.toml] [--no-plots]

Artifacts -> models/ ; metrics, reports and plots -> results/ (created if necessary).
See src/recommendation_engine/training.py for the exact steps.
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
    parser.add_argument("--log-level", default="INFO")
    args = parser.parse_args(argv)
    configure_logging(args.log_level)

    from recommendation_engine.training import train_all

    config = load_config(args.config)
    report = train_all(config, make_plots=not args.no_plots)

    print("\nModel status")
    for name, status in report["models"].items():
        print(f"  {name:<26} {status}  ({report['training_seconds'][name]:.1f}s)")
    print(f"\nArtifacts : {report['artifacts_dir']}")
    print(f"Results   : {report['results_dir']} (metrics.json, metrics.md, training_report.json)")
    print()
    print((config.results_dir / "metrics.md").read_text())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
