"""Generate the SYNTHETIC / DEMONSTRATION data set and example payloads.

    python scripts/generate_sample_data.py [--n-tickets 2000] [--n-demo 40] [--seed 42]

Writes (deterministically, given the seed):
    data/sample/historical_tickets.csv   repair history for training/evaluation
    data/sample/demo_tickets.json        tickets raised on the demo date
    data/sample/bookings.json            bookings on the demo dates
    examples/sample_*.json               the request payloads from the specification

None of these data come from a real organisation. See data/sample/README.md.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from recommendation_engine.config import load_config
from recommendation_engine.data.synthetic import (
    DATA_SOURCE_LABEL,
    DISCLAIMER,
    SAMPLE_BOOKINGS,
    example_files,
    generate_demo_tickets,
    generate_historical_tickets,
    write_json,
)


def main(argv: list[str] | None = None) -> int:
    config = load_config()
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("--n-tickets", type=int, default=2000)
    parser.add_argument("--n-demo", type=int, default=40)
    parser.add_argument("--seed", type=int, default=config.reproducibility.random_seed)
    parser.add_argument("--output-dir", type=Path, default=config.sample_data_dir)
    parser.add_argument("--examples-dir", type=Path, default=config.examples_dir)
    args = parser.parse_args(argv)

    history = generate_historical_tickets(n=args.n_tickets, seed=args.seed)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    history_path = args.output_dir / "historical_tickets.csv"
    history.to_csv(history_path, index=False)

    def wrapped(records: list) -> dict:
        return {"data_source": DATA_SOURCE_LABEL, "disclaimer": DISCLAIMER, "records": records}

    write_json(
        args.output_dir / "demo_tickets.json",
        wrapped(generate_demo_tickets(args.n_demo, args.seed)),
    )
    write_json(args.output_dir / "bookings.json", wrapped(SAMPLE_BOOKINGS))
    for name, payload in example_files().items():
        write_json(args.examples_dir / name, payload)

    counts = history["status"].value_counts().to_dict()
    print(DISCLAIMER)
    print(f"historical tickets : {len(history)} -> {history_path}")
    print(f"  status counts    : {counts}")
    print(f"  censored share   : {1 - history['observed'].mean():.1%}")
    print(f"demo tickets       : {args.n_demo}")
    print(f"bookings           : {len(SAMPLE_BOOKINGS)}")
    print(f"examples           : {args.examples_dir}")
    print(f"seed               : {args.seed}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
