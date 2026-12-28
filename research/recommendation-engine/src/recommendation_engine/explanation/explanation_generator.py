"""Deterministic, template-based explanation of a recommendation.

Every sentence is built from values the engine actually computed. No LLM, no invented facts, and
never "the AI recommends": the text explains the calculation.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from recommendation_engine.decision.base import Decision
from recommendation_engine.rooms.candidate_finder import CandidateResult
from recommendation_engine.schemas.common import ActionType, RecommendationStatus
from recommendation_engine.schemas.prediction import RepairTimePrediction
from recommendation_engine.schemas.recommendation import ScoredAction


@dataclass(frozen=True)
class ExplanationInput:
    prediction: RepairTimePrediction
    decision: Decision
    candidates: CandidateResult
    booking_start: datetime
    evaluation_time: datetime


def describe_action(action: ScoredAction) -> str:
    match action.action:
        case ActionType.REPAIR:
            return "waiting for the repair in place"
        case ActionType.RELOCATE:
            return f"relocating to {action.room_id}"
        case ActionType.RESCHEDULE:
            return "rescheduling the booking"
        case ActionType.PROCEED_DEGRADED:
            return "proceeding with degraded functionality"
    raise ValueError(f"unknown action {action.action}")  # pragma: no cover


def _pct(p: float) -> str:
    return f"{p:.0%}"


def _hours(h: float) -> str:
    return f"{h:.1f} h"


def _when(ts: datetime, reference: datetime) -> str:
    return f"{ts:%H:%M}" if ts.date() == reference.date() else f"{ts:%H:%M on %d %b %Y}"


def generate_explanation(data: ExplanationInput) -> str:
    pred, decision = data.prediction, data.decision
    sentences: list[str] = []

    model = pred.model_used + (
        f" (fallback from {pred.model_requested})" if pred.fallback_used else ""
    )
    sentences.append(
        f"Repair-time model: {model}. Predicted median repair time "
        f"{_hours(pred.median_hours)} from "
        f"ticket creation ({pred.interval_level:.0%} interval "
        f"{pred.lower_bound_hours:.1f}-{pred.upper_bound_hours:.1f} h"
        + (", conformally calibrated" if pred.calibrated else "")
        + ")."
    )

    start = _when(data.booking_start, data.evaluation_time)
    if decision.status == RecommendationStatus.REPAIR_RESOLVED:
        sentences.append(
            f"The ticket is marked RESOLVED, so the room is treated as ready for the {start} "
            "booking."
        )
    elif pred.hours_until_booking <= 0:
        sentences.append(
            f"The booking started at {start}, so waiting for the repair cannot help it "
            "(readiness probability 0%)."
        )
    else:
        elapsed = (
            f", given that the repair has already been open {_hours(pred.elapsed_repair_hours)}"
            if pred.conditioned_on_elapsed
            else ""
        )
        sentences.append(
            f"The booking starts at {start}, {_hours(pred.hours_until_booking)} after the "
            f"evaluation time; the estimated probability that the repair is complete by then is "
            f"{_pct(pred.probability_ready)}{elapsed}."
        )

    feasible = data.candidates.feasible_ids
    if feasible:
        noun = "room satisfies" if len(feasible) == 1 else "rooms satisfy"
        sentences.append(
            f"{len(feasible)} alternative {noun} the capacity, equipment and availability "
            f"constraints: {', '.join(feasible)}."
        )
    else:
        sentences.append(
            "No alternative room satisfies the capacity, equipment and availability constraints."
        )

    best = decision.recommended
    comparison = ""
    if len(decision.ranked) > 1:
        runner_up = decision.ranked[1]
        comparison = f", compared with {describe_action(runner_up)} ({runner_up.expected_cost:.2f})"
    sentences.append(
        f"Under the current prototype cost weights, {describe_action(best)} has the lowest "
        "expected "
        f"disruption cost ({best.expected_cost:.2f}){comparison}."
    )

    be = decision.break_even_probability
    if be is not None:
        if best.action == ActionType.REPAIR:
            sentences.append(
                f"Waiting remains the cheapest option while the readiness probability stays above "
                f"{_pct(be)}."
            )
        elif be >= 1.0:
            sentences.append(
                "Waiting for the repair would not be the cheapest option at any readiness "
                "probability."
            )
        else:
            sentences.append(
                f"Waiting for the repair would only be cheaper than the best alternative if the "
                f"readiness probability exceeded {_pct(be)}."
            )

    sentences.append("This is a recommendation for administrator review; no action has been taken.")
    return " ".join(sentences)
