"""Re-evaluation: explain how a fresh recommendation differs from an earlier one.

A recommendation can change because time passed (less time to repair; the repair has been open
longer), the repair status changed, the booking changed, rooms became unavailable or available,
or technician workload changed. The engine is stateless: the caller sends the CURRENT state plus
(optionally) the previous recommendation, and the service re-runs the full pipeline at
``current_time`` (see ``RecommendationService.reevaluate``). This module only compares the two
results and states the differences, using computed values only.

There is deliberately no background scheduler here; the calling application decides when to
re-evaluate (``next_reevaluation_at`` in each response is a suggestion).
"""

from __future__ import annotations

from recommendation_engine.schemas.common import ActionType, RecommendationStatus
from recommendation_engine.schemas.recommendation import (
    ChangeSummary,
    PreviousRecommendation,
    RecommendationResponse,
)

_PROBABILITY_EPSILON = 0.005  # changes below half a percentage point are reported as unchanged
_COST_EPSILON = 0.005


def _describe(action: ActionType, room_id: str | None) -> str:
    return {
        ActionType.REPAIR: "waiting for the repair in place",
        ActionType.RELOCATE: f"relocating to {room_id}",
        ActionType.RESCHEDULE: "rescheduling the booking",
        ActionType.PROCEED_DEGRADED: "proceeding with degraded functionality",
    }[action]


def summarize_changes(
    previous: PreviousRecommendation, current: RecommendationResponse
) -> ChangeSummary:
    reasons: list[str] = []
    prev_action = previous.recommended_action
    new_action = current.recommended_action

    if previous.evaluated_at is not None:
        delta_h = (current.evaluated_at - previous.evaluated_at).total_seconds() / 3600.0
        if abs(delta_h) >= 1 / 60:
            direction = "advanced" if delta_h > 0 else "moved back"
            reasons.append(
                f"Evaluation time {direction} by {abs(delta_h):.1f} h "
                f"({previous.evaluated_at:%H:%M} -> {current.evaluated_at:%H:%M})."
            )

    p_new = current.repair_prediction.probability_ready
    p_old = previous.repair_prediction.probability_ready if previous.repair_prediction else None
    delta_p = None if p_old is None else p_new - p_old
    if delta_p is not None:
        if abs(delta_p) >= _PROBABILITY_EPSILON:
            reasons.append(f"Readiness probability changed from {p_old:.0%} to {p_new:.0%}.")
        else:
            reasons.append(f"Readiness probability unchanged at {p_new:.0%}.")

    if current.status == RecommendationStatus.REPAIR_RESOLVED:
        reasons.append("The ticket is now RESOLVED, so the room is treated as ready.")

    lost: list[str] = []
    gained: list[str] = []
    if previous.candidate_rooms is not None:
        before = set(previous.candidate_rooms.feasible)
        after = set(current.candidate_rooms.feasible)
        lost, gained = sorted(before - after), sorted(after - before)
        rejected = {r.room_id: r for r in current.candidate_rooms.rejected}
        for room in lost:
            if room in rejected:
                reasons.append(
                    f"{room} is no longer feasible ({'; '.join(rejected[room].details)})."
                )
            else:
                reasons.append(f"{room} is no longer in the facility list.")
        reasons.extend(f"{room} is newly feasible." for room in gained)

    changed = (prev_action.action, prev_action.room_id) != (new_action.action, new_action.room_id)
    if changed:
        reasons.append(
            f"Recommended action changed from {_describe(prev_action.action, prev_action.room_id)}"
            f" to {_describe(new_action.action, new_action.room_id)}."
        )
    else:
        reasons.append(
            f"Recommended action unchanged ({_describe(new_action.action, new_action.room_id)})."
        )
        if (
            prev_action.expected_cost is not None
            and abs(prev_action.expected_cost - new_action.expected_cost) >= _COST_EPSILON
        ):
            reasons.append(
                f"Its expected cost changed from {prev_action.expected_cost:.2f} to "
                f"{new_action.expected_cost:.2f}."
            )

    return ChangeSummary(
        action_changed=changed,
        previous_action=prev_action.action,
        new_action=new_action.action,
        previous_room_id=prev_action.room_id,
        new_room_id=new_action.room_id,
        probability_ready_previous=p_old,
        probability_ready_current=p_new,
        probability_ready_delta=None if delta_p is None else round(delta_p, 4),
        rooms_no_longer_feasible=lost,
        rooms_newly_feasible=gained,
        reasons=reasons,
    )
