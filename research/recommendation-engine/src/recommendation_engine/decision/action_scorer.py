"""Expected-cost scoring of every candidate action.

Turns a :class:`DecisionContext` (booking, readiness probability, feasible rooms) into one
:class:`ActionEvaluation` per feasible action plus the reasons any action is infeasible. It does
not rank; ranking is :func:`~recommendation_engine.decision.base.rank_actions`.
"""

from __future__ import annotations

from dataclasses import dataclass

from recommendation_engine.config import EngineConfig
from recommendation_engine.decision.base import ActionEvaluation, DecisionContext
from recommendation_engine.decision.cost_model import (
    RelocationCost,
    break_even_probability,
    degraded_expected_cost,
    emergency_cost,
    failure_cost,
    fallback_cost,
    is_short_notice,
    relocation_cost,
    repair_expected_cost,
    reschedule_cost,
)
from recommendation_engine.schemas.common import ActionType
from recommendation_engine.schemas.facility import Facility
from recommendation_engine.schemas.recommendation import InfeasibleAction


@dataclass(frozen=True)
class RelocationOption:
    room: Facility
    planned: RelocationCost
    """Cost if relocated now (short notice only if the booking is < threshold away)."""
    emergency: RelocationCost
    """Cost of the same move as a last-minute fallback (short notice by assumption)."""
    floor_difference: int
    floor_known: bool


@dataclass(frozen=True)
class ScoringResult:
    evaluations: tuple[ActionEvaluation, ...]
    infeasible: tuple[InfeasibleAction, ...]
    break_even_probability: float | None
    warnings: tuple[str, ...]


def _fmt(value: float) -> str:
    return f"{value:.2f}"


class ActionScorer:
    def __init__(self, config: EngineConfig):
        self.config = config

    # ------------------------------------------------------------------ public

    def score(self, ctx: DecisionContext) -> ScoringResult:
        costs = self.config.costs
        booking = ctx.booking
        attendees, importance = booking.attendees, ctx.importance
        p = ctx.effective_probability_ready
        short_notice = is_short_notice(
            ctx.hours_until_booking, self.config.time.short_notice_threshold_hours
        )

        c_fail = failure_cost(importance, attendees, costs.failure)
        c_emergency = emergency_cost(attendees, costs.emergency)
        c_reschedule = reschedule_cost(importance, attendees, costs.reschedule)
        options, warnings = self._relocation_options(ctx, short_notice)

        best_emergency = min(
            options, key=lambda o: (o.emergency.total, o.room.room_id), default=None
        )
        q = costs.fallback.emergency_success_probability
        c_fallback = fallback_cost(
            emergency_success_probability=q,
            fallback_relocation_cost=best_emergency.emergency.total if best_emergency else None,
            emergency=c_emergency,
            failure=c_fail,
        )

        evaluations: list[ActionEvaluation] = [
            self._repair(p, c_fallback, c_fail, c_emergency, q, best_emergency, ctx),
            self._reschedule(importance, attendees, c_reschedule),
            *(self._relocate(o, attendees, short_notice) for o in options),
        ]
        infeasible: list[InfeasibleAction] = []
        if not options:
            infeasible.append(
                InfeasibleAction(
                    action=ActionType.RELOCATE,
                    reason="No alternative room satisfies all hard constraints (active, available "
                    "for the whole booking, sufficient capacity, required equipment).",
                )
            )
        degraded_reason = self._degraded_ineligibility(ctx)
        if degraded_reason is None:
            evaluations.append(self._degraded(ctx, p, c_fail))
        else:
            infeasible.append(
                InfeasibleAction(action=ActionType.PROCEED_DEGRADED, reason=degraded_reason)
            )

        break_even = None
        if not ctx.repair_resolved:
            best_alternative = min([c_reschedule, *(o.planned.total for o in options)])
            break_even = break_even_probability(c_fallback, best_alternative)

        return ScoringResult(
            evaluations=tuple(evaluations),
            infeasible=tuple(infeasible),
            break_even_probability=break_even,
            warnings=tuple(warnings),
        )

    # ------------------------------------------------------------------ relocation

    def _relocation_options(
        self, ctx: DecisionContext, short_notice: bool
    ) -> tuple[list[RelocationOption], list[str]]:
        cfg = self.config.costs.relocation
        emergency_short = self.config.costs.fallback.fallback_relocation_is_short_notice
        affected = ctx.candidates.affected_room
        affected_floor = affected.floor if affected is not None else None
        options: list[RelocationOption] = []
        unknown_floor: list[str] = []
        for room in ctx.candidates.feasible:
            if room.floor is not None and affected_floor is not None:
                known, diff = True, abs(room.floor - affected_floor)
            else:
                known, diff = False, 0
                unknown_floor.append(room.room_id)

            def cost(urgent: bool, room: Facility = room, diff: int = diff) -> RelocationCost:
                return relocation_cost(
                    attendees=ctx.booking.attendees,
                    capacity=room.capacity,
                    floor_difference=diff,
                    short_notice=urgent,
                    cfg=cfg,
                    distance_m=room.distance_m,
                )

            options.append(
                RelocationOption(
                    room=room,
                    planned=cost(short_notice),
                    emergency=cost(emergency_short or short_notice),
                    floor_difference=diff,
                    floor_known=known,
                )
            )
        warnings = []
        if unknown_floor:
            which = (
                "the affected room's floor is unknown"
                if affected_floor is None
                else f"floor unknown for {', '.join(unknown_floor)}"
            )
            warnings.append(
                f"Floor difference treated as 0 for {', '.join(unknown_floor)} because {which}."
            )
        return options, warnings

    def _relocate(
        self, option: RelocationOption, attendees: int, short_notice: bool
    ) -> ActionEvaluation:
        room = option.room
        floor_text = (
            f"floor difference {option.floor_difference}" if option.floor_known else "floor unknown"
        )
        reason = (
            f"{room.room_id} fits {attendees} attendees (capacity {room.capacity}) and has all "
            f"required equipment; {floor_text}"
            + ("; short-notice penalty applies" if short_notice else "")
            + "."
        )
        return ActionEvaluation(
            action=ActionType.RELOCATE,
            expected_cost=option.planned.total,
            reason=reason,
            room_id=room.room_id,
            cost_breakdown=option.planned.terms,
        )

    # ------------------------------------------------------------------ other actions

    def _repair(
        self,
        p: float,
        c_fallback: float,
        c_fail: float,
        c_emergency: float,
        q: float,
        best: RelocationOption | None,
        ctx: DecisionContext,
    ) -> ActionEvaluation:
        breakdown = {
            "probability_ready": p,
            "probability_not_ready": 1.0 - p,
            "fallback_cost": c_fallback,
            "failure_cost": c_fail,
            "emergency_cost": c_emergency,
            "emergency_success_probability": q if best else 0.0,
        }
        if best is not None:
            breakdown["fallback_relocation_cost"] = best.emergency.total
            fallback_text = (
                f"emergency relocation to {best.room.room_id} succeeds with probability {q:.0%}"
            )
        else:
            fallback_text = "no room is available for an emergency relocation"
        if ctx.repair_resolved:
            reason = "The ticket is RESOLVED, so the room is ready; no disruption is expected."
        else:
            reason = (
                f"P(repair complete before booking) = {p:.0%}. If it is not, the fallback costs "
                f"{_fmt(c_fallback)} ({fallback_text}; otherwise the event fails at "
                f"{_fmt(c_fail)})."
            )
        return ActionEvaluation(
            action=ActionType.REPAIR,
            expected_cost=repair_expected_cost(p, c_fallback),
            reason=reason,
            cost_breakdown=breakdown,
        )

    def _reschedule(self, importance: int, attendees: int, cost: float) -> ActionEvaluation:
        cfg = self.config.costs.reschedule
        return ActionEvaluation(
            action=ActionType.RESCHEDULE,
            expected_cost=cost,
            reason=f"Rescheduling an importance-{importance} event with {attendees} attendees.",
            cost_breakdown={
                "importance": cfg.importance_weight * importance,
                "attendees": cfg.attendee_weight * attendees,
            },
        )

    def _degraded_ineligibility(self, ctx: DecisionContext) -> str | None:
        """``None`` if PROCEED_DEGRADED is allowed, else the reason it is not."""
        if ctx.repair_resolved:
            return "The ticket is RESOLVED; degraded operation is not needed."
        category = ctx.category
        if category is None:
            return "The fault category is unknown; degraded operation is not permitted by default."
        rule = self.config.degraded.rule_for(category)
        if not rule.allowed:
            return f"Degraded operation is not permitted for {category} faults (configured rule)."
        if ctx.ticket.severity > rule.max_severity:
            return (
                f"Severity {ctx.ticket.severity} exceeds the maximum ({rule.max_severity}) for "
                f"degraded operation with {category} faults."
            )
        blocked = sorted(
            set(self.config.equipment_disabled_by(category)) & set(ctx.booking.required_equipment)
        )
        if blocked:
            return (
                f"The {category} fault disables {', '.join(blocked)}, which the booking requires."
            )
        return None

    def _degraded(self, ctx: DecisionContext, p: float, c_fail: float) -> ActionEvaluation:
        category = ctx.category or ""
        rule = self.config.degraded.rule_for(category)
        return ActionEvaluation(
            action=ActionType.PROCEED_DEGRADED,
            expected_cost=degraded_expected_cost(p, rule.impact_factor, c_fail),
            reason=(
                f"A severity-{ctx.ticket.severity} {category} fault does not disable required "
                f"equipment; if unrepaired, the event runs degraded at {rule.impact_factor:.0%} "
                "of the failure cost."
            ),
            cost_breakdown={
                "probability_not_ready": 1.0 - p,
                "impact_factor": rule.impact_factor,
                "failure_cost": c_fail,
            },
        )
