"""Command-line demonstration of the full pipeline.

python -m recommendation_engine                       # the specification's example request
python -m recommendation_engine --request my.json     # any request payload
python -m recommendation_engine --json                # print the raw response JSON
python -m recommendation_engine --demo-set            # every synthetic demo ticket, one line each
"""

from __future__ import annotations

import argparse
import json
import textwrap
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from recommendation_engine.config import EngineConfig, load_config
from recommendation_engine.data.synthetic import facilities_with_busy_intervals
from recommendation_engine.explanation.explanation_generator import describe_action
from recommendation_engine.schemas.common import ActionType
from recommendation_engine.schemas.recommendation import (
    RecommendationRequest,
    RecommendationResponse,
    ScoredAction,
)
from recommendation_engine.service.recommendation_service import RecommendationService
from recommendation_engine.utils.logging import configure_logging

MODEL_DISPLAY_NAMES = {
    "per_category_baseline": "Per-category quantile baseline (M1)",
    "decision_tree": "Decision tree (M2)",
    "lightgbm_quantile": "LightGBM Quantile Regression (M3)",
    "ngboost": "NGBoost log-normal (M5)",
    "random_survival_forest": "Random Survival Forest (M6, experimental)",
}

WIDTH = 60
RULE, THIN = "=" * WIDTH, "-" * WIDTH


def _label(action: ScoredAction) -> str:
    if action.action == ActionType.RELOCATE:
        return f"RELOCATE -> {action.room_id}"
    return {"REPAIR": "REPAIR IN PLACE"}.get(action.action.value, action.action.value)


def format_report(resp: RecommendationResponse) -> str:
    pred = resp.repair_prediction
    lines = [RULE, "RECOMMENDATION ENGINE", RULE, ""]
    lines += [
        f"Ticket: {resp.ticket_id}",
        f"Booking: {resp.booking_id}",
        f"Affected Room: {resp.affected_room_id}",
        f"Evaluated at: {resp.evaluated_at:%Y-%m-%d %H:%M}",
        "",
        "Repair-time model:",
        MODEL_DISPLAY_NAMES.get(pred.model_used, pred.model_used),
    ]
    if pred.fallback_used:
        lines.append(f"  (fallback used; requested {pred.model_requested})")
        lines += [f"  - {reason.strip()}" for reason in (pred.fallback_reason or "").split(";")]
    lines += [
        "",
        f"Median repair time: {pred.median_hours:.1f} hours",
        f"90th percentile: {pred.quantiles.get('q90', pred.upper_bound_hours):.1f} hours",
        f"Repair open so far: {pred.elapsed_repair_hours:.1f} hours",
        "",
        f"Time until booking: {pred.hours_until_booking:.1f} hours",
        "",
        f"Probability of readiness: {pred.probability_ready:.0%}",
        "",
        "Feasible alternative rooms:",
    ]
    lines += [f"- {r}" for r in resp.candidate_rooms.feasible] or ["- none"]
    if resp.candidate_rooms.rejected:
        lines += ["", "Rejected rooms:"]
        lines += [f"- {r.room_id}: {'; '.join(r.details)}" for r in resp.candidate_rooms.rejected]
    lines += ["", THIN, "RANKED OPTIONS", THIN, ""]
    for action in resp.alternatives:
        lines += [
            f"{action.rank}. {_label(action)}",
            f"   Expected cost: {action.expected_cost:.2f}",
            "",
        ]
    if resp.infeasible_actions:
        lines.append("Not considered:")
        lines += [f"- {a.action.value}: {a.reason}" for a in resp.infeasible_actions]
        lines.append("")
    lines += [THIN, "RECOMMENDATION", THIN, "", _label(resp.recommended_action), ""]
    if resp.break_even_probability is not None:
        lines += [f"Break-even readiness probability: {resp.break_even_probability:.0%}", ""]
    lines += ["Reason:", *textwrap.wrap(resp.explanation, WIDTH)]
    if resp.warnings:
        lines += ["", "Warnings:", *(f"- {w}" for w in resp.warnings)]
    lines += [
        "",
        f"Status: {resp.status.value}   Recommendation ID: {resp.recommendation_id}",
        RULE,
    ]
    return "\n".join(lines)


def _records(path: Path) -> list[dict[str, Any]]:
    data = json.loads(path.read_text())
    return data["records"] if isinstance(data, dict) and "records" in data else data


def run_demo_set(service: RecommendationService, config: EngineConfig) -> str:
    """Evaluate every synthetic demo ticket against the next booking in its room."""
    tickets = _records(config.sample_data_dir / "demo_tickets.json")
    bookings = sorted(
        _records(config.sample_data_dir / "bookings.json"), key=lambda b: b["start_time"]
    )
    facilities = json.loads((config.examples_dir / "sample_facilities.json").read_text())

    header = (
        f"{'ticket':<6} {'category':<16} {'sev':>3} {'room':<7} {'booking':<7} {'att':>4} "
        f"{'P(ready)':>8} {'rooms':>5}  {'recommended':<22} {'cost':>7}"
    )
    lines = [
        "SYNTHETIC demo tickets (each evaluated 30 minutes after it was raised)",
        header,
        "-" * len(header),
    ]
    for ticket in tickets:
        evaluation = datetime.fromisoformat(ticket["created_at"]) + timedelta(minutes=30)
        booking = next(
            (
                b
                for b in bookings
                if b["room_id"] == ticket["room_id"]
                and datetime.fromisoformat(b["start_time"]) > evaluation
            ),
            None,
        )
        if booking is None:
            continue
        request = RecommendationRequest.model_validate(
            {
                "ticket": ticket,
                "booking": booking,
                "facilities": facilities_with_busy_intervals(
                    facilities, bookings, booking["booking_id"]
                ),
                "operational_context": {
                    "open_ticket_count": 4,
                    "technicians_available": 2,
                    "evaluation_time": evaluation.isoformat(),
                },
            }
        )
        resp = service.recommend(request)
        rec = resp.recommended_action
        lines.append(
            f"{ticket['ticket_id']:<6} {ticket['category']:<16} {ticket['severity']:>3} "
            f"{ticket['room_id']:<7} {booking['booking_id']:<7} {booking['attendees']:>4} "
            f"{resp.repair_prediction.probability_ready:>8.0%} "
            f"{len(resp.candidate_rooms.feasible):>5}  {_label(rec):<22} {rec.expected_cost:>7.2f}"
        )
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    parser.add_argument(
        "--request", type=Path, help="request JSON (default: examples/sample_request.json)"
    )
    parser.add_argument("--config", type=Path, help="alternative engine.toml")
    parser.add_argument("--json", action="store_true", help="print the response as JSON")
    parser.add_argument("--demo-set", action="store_true", help="run all synthetic demo tickets")
    parser.add_argument("--log-level", default="WARNING")
    args = parser.parse_args(argv)

    configure_logging(args.log_level)
    config = load_config(args.config)
    service = RecommendationService(config)

    if args.demo_set:
        print(run_demo_set(service, config))
        return 0

    path = args.request or config.examples_dir / "sample_request.json"
    request = RecommendationRequest.model_validate_json(path.read_text())
    response = service.recommend(request)
    print(response.model_dump_json(indent=2) if args.json else format_report(response))
    return 0


__all__ = ["describe_action", "format_report", "main", "run_demo_set"]
