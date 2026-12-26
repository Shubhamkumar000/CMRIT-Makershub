"""Run every request file in a folder and print one summary line per file.

    python scripts/run_samples.py                 # all files in my_requests/
    python scripts/run_samples.py path/to/folder

For the full report of a single file use:
    python -m recommendation_engine --request my_requests/<file>.json
"""

from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path

from pydantic import ValidationError

from recommendation_engine.config import load_config
from recommendation_engine.schemas import RecommendationRequest
from recommendation_engine.schemas.common import ActionType
from recommendation_engine.service.recommendation_service import RecommendationService
from recommendation_engine.utils.validation import EngineValidationError


def _label(action: str, room: str | None) -> str:
    return f"RELOCATE -> {room}" if action == ActionType.RELOCATE else action


def main(argv: list[str] | None = None) -> int:
    config = load_config()
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument("folder", nargs="?", type=Path, default=config.project_root / "my_requests")
    args = parser.parse_args(argv)
    logging.disable(logging.INFO)

    files = sorted(args.folder.glob("*.json"))
    if not files:
        print(f"No .json files in {args.folder}")
        return 1

    service = RecommendationService(config)
    header = (
        f"{'file':<44} {'status':<20} {'P(ready)':>8}  {'rooms':>5}  "
        f"{'recommended':<22} {'cost':>7}"
    )
    print(header)
    print("-" * len(header))
    for path in files:
        try:
            request = RecommendationRequest.model_validate_json(path.read_text())
            resp = service.recommend(request)
        except ValidationError as exc:
            first = exc.errors()[0]
            where = ".".join(str(p) for p in first.get("loc", ()))
            detail = f"{first['type']}: {where} - {first['msg']}"
            print(f"{path.name:<44} {'INPUT ERROR (400)':<20} {detail}")
            continue
        except EngineValidationError as exc:
            print(f"{path.name:<44} {'INPUT ERROR (400)':<20} {exc.code.value}: {exc.message}")
            continue
        except json.JSONDecodeError as exc:
            print(f"{path.name:<44} {'INVALID JSON':<20} {exc}")
            continue
        rec = resp.recommended_action
        print(
            f"{path.name:<44} {resp.status.value:<20} "
            f"{resp.repair_prediction.probability_ready:>8.0%}  "
            f"{len(resp.candidate_rooms.feasible):>5}  "
            f"{_label(rec.action.value, rec.room_id):<22} {rec.expected_cost:>7.2f}"
        )
        notes = [w for w in resp.warnings if "inferred" in w or "already started" in w]
        if resp.ticket_category.category_source.value != "PROVIDED":
            notes.insert(
                0,
                f"category {resp.ticket_category.category_used} "
                f"({resp.ticket_category.category_source.value.lower()})",
            )
        for note in notes[:1]:
            print(f"{'':<44} note: {note}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
