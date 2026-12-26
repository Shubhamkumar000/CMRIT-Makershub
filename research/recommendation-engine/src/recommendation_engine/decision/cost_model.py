"""Prototype cost formulas (research design, spec section 13-14).

Pure functions of their inputs and the configured weights; no I/O, no models. Every weight comes
from ``config/engine.toml``. These are PROTOTYPE assumptions that require calibration against real
operational data; they are not universal real-world costs.

Symbols: ``imp`` = event importance, ``att`` = attendees, ``p`` = readiness probability,
``q`` = probability an emergency fallback relocation succeeds.

=====================  ==========================================================================
C_fail                 base * imp * (1 + att / attendee_scale)             (10 * imp * (1 + att/20))
C_reschedule           importance_weight * imp + attendee_weight * att       (4 * imp + 0.1 * att)
C_relocate(room)       base + attendee_weight * att + spare_capacity_weight * spare_share
                       + floor_difference_weight * |floor diff|
                       + short_notice_penalty * short_notice
                       (+ distance_weight_per_100m * distance/100, weight 0 by default)
C_emergency            base + attendee_weight * att                               (3 + 0.05 * att)
C_fallback             q * (C_relocate_fallback + C_emergency) + (1 - q) * C_fail
E[REPAIR]              (1 - p) * C_fallback
E[PROCEED_DEGRADED]    (1 - p) * impact_factor * C_fail                       [ASSUMPTION, D2]
=====================  ==========================================================================
"""

from __future__ import annotations

from dataclasses import dataclass

from recommendation_engine.config import (
    EmergencyCostConfig,
    FailureCostConfig,
    RelocationCostConfig,
    RescheduleCostConfig,
)


def _check_probability(name: str, value: float) -> None:
    if not 0.0 <= value <= 1.0:
        raise ValueError(f"{name} must be in [0, 1], got {value}")


def failure_cost(importance: int, attendees: int, cfg: FailureCostConfig) -> float:
    """Cost of the event failing outright (room not ready, no fallback)."""
    return cfg.base * importance * (1.0 + attendees / cfg.attendee_scale)


def reschedule_cost(importance: int, attendees: int, cfg: RescheduleCostConfig) -> float:
    return cfg.importance_weight * importance + cfg.attendee_weight * attendees


def emergency_cost(attendees: int, cfg: EmergencyCostConfig) -> float:
    """Extra disruption of an unplanned, last-minute move."""
    return cfg.base + cfg.attendee_weight * attendees


def spare_capacity_share(capacity: int, attendees: int) -> float:
    """``(capacity - attendees) / capacity`` in [0, 1) (decision D3).

    Only defined for rooms that fit the booking; the candidate finder guarantees this.
    """
    if capacity < attendees:
        raise ValueError(f"room capacity {capacity} is below attendees {attendees}")
    return (capacity - attendees) / capacity


def is_short_notice(hours_until_booking: float, threshold_hours: float) -> bool:
    """True if the booking starts in LESS than ``threshold_hours`` (or has already started)."""
    return hours_until_booking < threshold_hours


@dataclass(frozen=True)
class RelocationCost:
    total: float
    terms: dict[str, float]


def relocation_cost(
    *,
    attendees: int,
    capacity: int,
    floor_difference: int,
    short_notice: bool,
    cfg: RelocationCostConfig,
    distance_m: float | None = None,
) -> RelocationCost:
    """Cost of moving the booking to a given (feasible) room, with each additive term."""
    terms = {
        "base": cfg.base,
        "attendees": cfg.attendee_weight * attendees,
        "spare_capacity": cfg.spare_capacity_weight * spare_capacity_share(capacity, attendees),
        "floor_difference": cfg.floor_difference_weight * abs(floor_difference),
        "short_notice": cfg.short_notice_penalty * (1.0 if short_notice else 0.0),
        "distance": cfg.distance_weight_per_100m * ((distance_m or 0.0) / 100.0),
    }
    return RelocationCost(total=sum(terms.values()), terms=terms)


def fallback_cost(
    *,
    emergency_success_probability: float,
    fallback_relocation_cost: float | None,
    emergency: float,
    failure: float,
) -> float:
    """``q * (C_reloc + C_emergency) + (1 - q) * C_fail``.

    If there is no feasible room (``fallback_relocation_cost is None``), an emergency relocation
    is impossible: ``q`` is effectively 0 and the fallback cost is ``C_fail``.
    """
    _check_probability("emergency_success_probability", emergency_success_probability)
    if fallback_relocation_cost is None:
        return failure
    q = emergency_success_probability
    return q * (fallback_relocation_cost + emergency) + (1.0 - q) * failure


def repair_expected_cost(probability_ready: float, fallback: float) -> float:
    """``(1 - p) * C_fallback``: pay the fallback cost only if the repair is not done in time."""
    _check_probability("probability_ready", probability_ready)
    return (1.0 - probability_ready) * fallback


def degraded_expected_cost(probability_ready: float, impact_factor: float, failure: float) -> float:
    """``(1 - p) * impact_factor * C_fail``: degradation only matters if not repaired in time."""
    _check_probability("probability_ready", probability_ready)
    _check_probability("impact_factor", impact_factor)
    return (1.0 - probability_ready) * impact_factor * failure


def break_even_probability(fallback: float, best_alternative: float) -> float | None:
    """Readiness probability at which waiting costs the same as the best p-independent action.

    Solves ``(1 - p*) * C_fallback = C_alt``  ->  ``p* = 1 - C_alt / C_fallback``, clipped to
    [0, 1]. Waiting is cheaper whenever ``p > p*``. ``None`` if ``C_fallback`` is 0.
    """
    if fallback <= 0:
        return None
    return min(1.0, max(0.0, 1.0 - best_alternative / fallback))
