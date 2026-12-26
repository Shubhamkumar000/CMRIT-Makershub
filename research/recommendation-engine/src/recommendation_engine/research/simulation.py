"""Discrete-event policy simulation (RQ2, RQ3): policies P1-P7 on paired episodes.

Design (anti-circular by construction)
--------------------------------------
* Every episode is ONE fault threatening ONE booking (the paper's single-fault, next-booking
  scope). The fault is a REAL held-out test ticket from a Stage-1 dataset: its realised repair
  duration T_true and the Stage-1 model's prediction for it (M3+M4 quantiles, produced without
  ever seeing that ticket). Policies P1-P6 see the prediction; only the evaluator (and P7) see
  T_true.
* The room/booking environment is synthetic (D4): the booking's start, size and equipment needs,
  a set of candidate rooms with capacities, equipment and floors, rooms already booked at the
  fault time (background demand), and rooms that get booked later, before the event (future
  demand). Everything exogenous is drawn BEFORE any policy acts, from a seeded generator, so all
  policies face exactly the same episodes (common random numbers).
* P5 and P6 call the production decision engine (ExpectedCostDecisionEngine) unchanged.
  P6 re-checks at a fixed cadence: if the repair has finished it stops; otherwise it recomputes
  P(T <= L | T > m) (Eq. 5) with the CURRENT calendar and may switch to relocation/rescheduling.
* Outcomes are REALISED, not expected: waiting succeeds only if T_true <= L; otherwise an
  emergency move happens at the booking start if a suitable room is actually free then, else the
  booking fails (cancellation). Costs use the same prototype formulas and weights for every
  policy (decision/cost_model.py).

Statistics: replication-level means; paired differences across replications with t-based 95 %
CIs; Holm correction over the pre-specified confirmatory contrasts.
"""

from __future__ import annotations

import json
import math
import time
from collections.abc import Callable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict, dataclass, field, replace
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from recommendation_engine.config import EngineConfig, load_config
from recommendation_engine.decision import cost_model as cm
from recommendation_engine.decision.decision_engine import (
    DecisionContext,
    ExpectedCostDecisionEngine,
)
from recommendation_engine.prediction.distribution import (
    InterpolatedQuantileDistribution,
    readiness_probability,
)
from recommendation_engine.research.stats import holm, paired_t
from recommendation_engine.rooms.candidate_finder import (
    CandidateResult,
    HardConstraintCandidateFinder,
)
from recommendation_engine.schemas import (
    ActionType,
    Booking,
    Facility,
    FaultTicket,
    RepairTimePrediction,
)
from recommendation_engine.schemas.prediction import quantile_key

POLICIES = ("P1", "P2", "P3", "P4", "P5", "P6", "P7")
POLICY_NAMES = {
    "P1": "Severity-first",
    "P2": "Always relocate",
    "P3": "Capacity-first",
    "P4": "Point estimate",
    "P5": "Distributional",
    "P6": "Re-evaluated",
    "P7": "Oracle",
}
EQUIPMENT = (
    "PROJECTOR",
    "WHITEBOARD",
    "VIDEO_CONFERENCE",
    "SPEAKERS",
    "MICROPHONE",
    "DISPLAY_SCREEN",
)
CAPACITIES = (12, 20, 30, 45, 60, 80, 100)
EVENTS = (
    ("TEAM_MEETING", 0.40),
    ("MENTOR_SESSION", 0.20),
    ("WORKSHOP", 0.25),
    ("INVESTOR_PITCH", 0.15),
)
EMERGENCY_DELAY_MIN = 15.0
BASE_TIME = datetime(2030, 1, 7, 8, 0)

# Simulation-specific degraded-operation rules for FMUCD building systems ([ASSUMPTION]).
SIM_DEGRADED_RULES = {
    "HVAC": {"allowed": True, "max_severity": 3, "impact_factor": 0.30},
    "PLUMBING": {"allowed": True, "max_severity": 3, "impact_factor": 0.20},
    "INTERIOR_FINISHES": {"allowed": True, "max_severity": 3, "impact_factor": 0.10},
    "FURNISHINGS": {"allowed": True, "max_severity": 3, "impact_factor": 0.10},
    "INTERIOR_CONSTRUCTION": {"allowed": True, "max_severity": 3, "impact_factor": 0.15},
    "EXTERIOR_ENCLOSURE": {"allowed": True, "max_severity": 3, "impact_factor": 0.10},
    "ROOFING": {"allowed": True, "max_severity": 3, "impact_factor": 0.20},
}
SIM_CATEGORY_EQUIPMENT = {
    "ELECTRICAL": ["PROJECTOR", "DISPLAY_SCREEN", "SPEAKERS", "MICROPHONE", "VIDEO_CONFERENCE"],
    "EQUIPMENT": ["PROJECTOR", "DISPLAY_SCREEN", "VIDEO_CONFERENCE"],
}


# =========================================================================== scenarios


@dataclass(frozen=True)
class Scenario:
    name: str
    demand: str = "medium"  # low / medium / high
    slack: str = "medium"  # short / medium / long
    rooms: str = "moderate"  # abundant / moderate / scarce
    dispersion: str = "base"  # low / base / high
    tech_load: str = "nominal"  # nominal / overloaded
    failure_cost: float = 1.0  # 0.5 / 1 / 2
    recheck: str = "base"  # coarse / base / frequent


@dataclass(frozen=True)
class SourceSpec:
    """Where fault tickets come from and the time scale of the environment."""

    dataset: str
    slack_hours: dict[str, tuple[float, float]]
    recheck_hours: dict[str, float]
    new_booking_rate_per_hour: dict[str, float]


SOURCES = {
    "D2": SourceSpec(
        dataset="D2",
        slack_hours={"short": (4.0, 24.0), "medium": (24.0, 72.0), "long": (72.0, 168.0)},
        recheck_hours={"coarse": 24.0, "base": 8.0, "frequent": 2.0},
        new_booking_rate_per_hour={"low": 0.002, "medium": 0.006, "high": 0.012},
    ),
    "D1": SourceSpec(
        dataset="D1",
        slack_hours={"short": (1.0, 4.0), "medium": (4.0, 24.0), "long": (24.0, 72.0)},
        recheck_hours={"coarse": 8.0, "base": 2.0, "frequent": 0.5},
        new_booking_rate_per_hour={"low": 0.004, "medium": 0.012, "high": 0.024},
    ),
}
BACKGROUND_BUSY = {"low": 0.2, "medium": 0.4, "high": 0.6}
N_CANDIDATE_ROOMS = {"abundant": 10, "moderate": 6, "scarce": 3}


def scenario_grid() -> list[Scenario]:
    """Base scenario plus one-factor-at-a-time variations over Table VI."""
    base = Scenario("base")
    grid = [base]
    for attr, levels in (
        ("demand", ("low", "high")),
        ("slack", ("short", "long")),
        ("rooms", ("abundant", "scarce")),
        ("dispersion", ("low", "high")),
        ("tech_load", ("overloaded",)),
        ("failure_cost", (0.5, 2.0)),
        ("recheck", ("coarse", "frequent")),
    ):
        for level in levels:
            change: dict[str, Any] = {attr: level}
            grid.append(replace(base, name=f"{attr}={level}", **change))
    return grid


# =========================================================================== ticket pool


@dataclass
class TicketPool:
    levels: list[float]
    true_hours: np.ndarray
    quantiles: np.ndarray  # calibrated M3+M4 quantile matrix (n, levels)
    category: np.ndarray
    severity: np.ndarray
    log_width_80: np.ndarray
    workload_rank: np.ndarray

    def subset(self, mask: np.ndarray) -> TicketPool:
        return TicketPool(
            self.levels,
            self.true_hours[mask],
            self.quantiles[mask],
            self.category[mask],
            self.severity[mask],
            self.log_width_80[mask],
            self.workload_rank[mask],
        )


def _severity_from_priority(code: str) -> int:
    """1st/2nd priority level (emergency/urgent) -> severity 4/3; anything else -> 2."""
    tail = str(code).split(":", 1)[-1]
    digits = "".join(ch for ch in tail if ch.isdigit() or ch == ".")
    try:
        level = float(digits.split(".")[0] if digits else "9")
    except ValueError:
        level = 9.0
    return 4 if level <= 1 else 3 if level <= 2 else 2


def load_pool(results_dir: Path, dataset: str) -> TicketPool:
    tickets = pd.read_pickle(results_dir / f"stage1_{dataset}_test_tickets.pkl")
    npz = np.load(results_dir / f"stage1_{dataset}_test_quantiles.npz")
    levels = [float(x) for x in npz["levels"]]
    q = npz["M3_M4"]
    i10, i90 = levels.index(0.1), levels.index(0.9)
    if "priority_code" in tickets:
        severity = tickets["priority_code"].map(_severity_from_priority).to_numpy()
    else:  # D1: impact 1 (high) .. 3 (low)
        severity = tickets["impact"].map({1: 4, 2: 3}).fillna(2).astype(int).to_numpy()
    group = (
        tickets["university"] if "university" in tickets else pd.Series("all", index=tickets.index)
    )
    workload_rank = tickets.groupby(group)["open_workload"].rank(pct=True).to_numpy()
    return TicketPool(
        levels=levels,
        true_hours=tickets["repair_hours"].to_numpy(dtype=float),
        quantiles=q,
        category=tickets["category"].astype(str).to_numpy(),
        severity=severity,
        log_width_80=np.log(np.maximum(q[:, i90], 1e-3) / np.maximum(q[:, i10], 1e-3)),
        workload_rank=workload_rank,
    )


def filter_pool(pool: TicketPool, scenario: Scenario) -> TicketPool:
    mask = np.ones(len(pool.true_hours), dtype=bool)
    lo, hi = np.quantile(pool.log_width_80, [1 / 3, 2 / 3])
    if scenario.dispersion == "low":
        mask &= pool.log_width_80 <= lo
    elif scenario.dispersion == "high":
        mask &= pool.log_width_80 >= hi
    if scenario.tech_load == "overloaded":
        mask &= pool.workload_rank >= 2 / 3
    return pool.subset(mask)


# =========================================================================== episodes


@dataclass
class Room:
    room_id: str
    capacity: int
    floor: int
    equipment: list[str]
    busy_at_start: bool
    taken_at_hour: float | None  # hours after t0 when an exogenous booking claims it


@dataclass
class Episode:
    ticket_index: int
    slack: float
    duration_h: float
    attendees: int
    event_type: str
    required: list[str]
    affected: Room
    candidates: list[Room]
    true_hours: float


def make_episode(
    rng: np.random.Generator, pool: TicketPool, scenario: Scenario, source: SourceSpec
) -> Episode:
    i = int(rng.integers(len(pool.true_hours)))
    lo, hi = source.slack_hours[scenario.slack]
    slack = float(rng.uniform(lo, hi))
    duration_h = float(rng.integers(1, 4))
    cap = int(rng.choice(CAPACITIES[1:6]))
    equip = sorted({e for e in EQUIPMENT if rng.random() < 0.7} | {"WHITEBOARD"})
    affected = Room("ROOM_X", cap, int(rng.integers(0, 5)), equip, False, None)
    attendees = max(2, int(math.ceil(rng.uniform(0.3, 0.9) * cap)))
    required = sorted(e for e in equip if rng.random() < 0.5)
    names = [name for name, _ in EVENTS]
    probs = [prob for _, prob in EVENTS]
    event = str(rng.choice(names, p=probs))
    rate = source.new_booking_rate_per_hour[scenario.demand]
    candidates = []
    for k in range(N_CANDIDATE_ROOMS[scenario.rooms]):
        c_equip = sorted(e for e in EQUIPMENT if rng.random() < 0.6)
        busy = bool(rng.random() < BACKGROUND_BUSY[scenario.demand])
        taken = None
        if not busy:
            u = rng.random()
            t_claim = -math.log(1.0 - u) / rate  # exponential claim time
            taken = t_claim if t_claim < slack else None
        candidates.append(
            Room(
                f"ROOM_{k:02d}",
                int(rng.choice(CAPACITIES)),
                int(rng.integers(0, 5)),
                c_equip,
                busy,
                taken,
            )
        )
    return Episode(
        i,
        slack,
        duration_h,
        attendees,
        event,
        required,
        affected,
        candidates,
        float(pool.true_hours[i]),
    )


# =========================================================================== engine glue


@dataclass
class EngineAdapter:
    cfg: EngineConfig
    levels: list[float]
    engine: ExpectedCostDecisionEngine = field(init=False)
    finder: HardConstraintCandidateFinder = field(init=False)

    def __post_init__(self) -> None:
        self.engine = ExpectedCostDecisionEngine(self.cfg)
        self.finder = HardConstraintCandidateFinder()

    def facilities(
        self, ep: Episode, at_hour: float, reserved: str | None = None
    ) -> list[Facility]:
        out = [
            Facility(
                room_id=ep.affected.room_id,
                capacity=ep.affected.capacity,
                floor=ep.affected.floor,
                equipment=ep.affected.equipment,
            )
        ]
        for r in ep.candidates:
            free = not r.busy_at_start and (r.taken_at_hour is None or r.taken_at_hour > at_hour)
            if reserved == r.room_id:
                free = True
            out.append(
                Facility(
                    room_id=r.room_id,
                    capacity=r.capacity,
                    floor=r.floor,
                    equipment=r.equipment,
                    available=free,
                )
            )
        return out

    def objects(self, ep: Episode, pool: TicketPool) -> tuple[FaultTicket, Booking]:
        cat = pool.category[ep.ticket_index]
        ticket = FaultTicket(
            ticket_id=f"SIM{ep.ticket_index}",
            category=cat,
            severity=int(pool.severity[ep.ticket_index]),
            priority=2,
            room_id=ep.affected.room_id,
            created_at=BASE_TIME,
        )
        start = BASE_TIME + timedelta(hours=ep.slack)
        booking = Booking(
            booking_id="SIMB",
            room_id=ep.affected.room_id,
            start_time=start,
            end_time=start + timedelta(hours=ep.duration_h),
            event_type=ep.event_type,
            attendees=ep.attendees,
            required_equipment=ep.required,
        )
        return ticket, booking

    def candidates(self, ep: Episode, booking: Booking, at_hour: float) -> CandidateResult:
        return self.finder.find(booking, self.facilities(ep, at_hour), ep.affected.room_id)

    def prediction(self, dist, slack: float, elapsed: float) -> RepairTimePrediction:
        remaining = slack - elapsed
        ready = readiness_probability(dist, remaining, elapsed, condition_on_elapsed=True)
        qs = {quantile_key(t): float(v) for t, v in zip(self.levels, dist.values, strict=True)}
        return RepairTimePrediction(
            model_requested="lightgbm_quantile",
            model_used="lightgbm_quantile",
            fallback_used=False,
            calibrated=True,
            quantiles=qs,
            median_hours=qs["q50"],
            lower_bound_hours=qs["q05"],
            upper_bound_hours=qs["q95"],
            interval_level=0.9,
            probability_ready=ready.probability,
            hours_until_booking=remaining,
            elapsed_repair_hours=elapsed,
            conditioned_on_elapsed=ready.conditioned_on_elapsed,
        )

    def decide(self, ticket, booking, dist, ep: Episode, at_hour: float):
        ctx = DecisionContext(
            ticket=ticket,
            booking=booking,
            importance=self.importance(booking),
            prediction=self.prediction(dist, ep.slack, at_hour),
            candidates=self.candidates(ep, booking, at_hour),
            evaluation_time=BASE_TIME + timedelta(hours=at_hour),
        )
        return self.engine.decide(ctx).recommended

    def importance(self, booking: Booking) -> int:
        return self.cfg.event_importance[booking.event_type]


# =========================================================================== realised outcomes


@dataclass
class Outcome:
    cost: float
    cancelled: bool = False
    emergency: bool = False
    relocated: bool = False
    unnecessary_relocation: bool = False
    rescheduled: bool = False
    degraded_used: bool = False
    attendee_minutes: float = 0.0


class Evaluator:
    def __init__(self, cfg: EngineConfig, adapter: EngineAdapter):
        self.cfg = cfg
        self.adapter = adapter

    def _floor_diff(self, ep: Episode, room_id: str) -> int:
        room = next(r for r in ep.candidates if r.room_id == room_id)
        return abs(room.floor - ep.affected.floor)

    def relocation_cost(self, ep: Episode, room_id: str, short_notice: bool) -> float:
        room = next(r for r in ep.candidates if r.room_id == room_id)
        return cm.relocation_cost(
            attendees=ep.attendees,
            capacity=room.capacity,
            floor_difference=self._floor_diff(ep, room_id),
            short_notice=short_notice,
            cfg=self.cfg.costs.relocation,
        ).total

    def failure(self, ep: Episode, importance: int) -> float:
        return cm.failure_cost(importance, ep.attendees, self.cfg.costs.failure)

    def wait(
        self,
        ep: Episode,
        booking: Booking,
        importance: int,
        category: str,
        severity: int,
        degraded: bool = False,
    ) -> Outcome:
        if ep.true_hours <= ep.slack:
            return Outcome(0.0)
        minutes = ep.duration_h * 60 * ep.attendees
        if degraded:
            rule = self.cfg.degraded.rule_for(category)
            return Outcome(
                rule.impact_factor * self.failure(ep, importance),
                degraded_used=True,
                attendee_minutes=minutes * rule.impact_factor,
            )
        feasible = self.adapter.candidates(ep, booking, at_hour=ep.slack).feasible
        if feasible:
            costs = [self.relocation_cost(ep, f.room_id, True) for f in feasible]
            c = min(costs) + cm.emergency_cost(ep.attendees, self.cfg.costs.emergency)
            return Outcome(c, emergency=True, attendee_minutes=EMERGENCY_DELAY_MIN * ep.attendees)
        return Outcome(self.failure(ep, importance), cancelled=True, attendee_minutes=minutes)

    def relocate(self, ep: Episode, room_id: str, at_hour: float) -> Outcome:
        short = (ep.slack - at_hour) < self.cfg.time.short_notice_threshold_hours
        return Outcome(
            self.relocation_cost(ep, room_id, short),
            relocated=True,
            unnecessary_relocation=ep.true_hours <= ep.slack,
        )

    def reschedule(self, ep: Episode, importance: int) -> Outcome:
        c = cm.reschedule_cost(importance, ep.attendees, self.cfg.costs.reschedule)
        return Outcome(c, rescheduled=True, attendee_minutes=ep.duration_h * 60 * ep.attendees)


# =========================================================================== policies


def _best_room(
    adapter: EngineAdapter,
    evaluator: Evaluator,
    ep: Episode,
    booking: Booking,
    at_hour: float,
    largest: bool = False,
) -> str | None:
    feasible = adapter.candidates(ep, booking, at_hour).feasible
    if not feasible:
        return None
    if largest:
        return max(feasible, key=lambda f: (f.capacity, f.room_id)).room_id
    short = (ep.slack - at_hour) < evaluator.cfg.time.short_notice_threshold_hours
    return min(
        feasible, key=lambda f: (evaluator.relocation_cost(ep, f.room_id, short), f.room_id)
    ).room_id


def run_episode(
    ep: Episode,
    pool: TicketPool,
    adapter: EngineAdapter,
    evaluator: Evaluator,
    recheck_hours: float,
) -> dict[str, Outcome]:
    ticket, booking = adapter.objects(ep, pool)
    importance = adapter.importance(booking)
    cat, sev = ticket.category or "", ticket.severity
    dist = InterpolatedQuantileDistribution(pool.levels, pool.quantiles[ep.ticket_index])
    median = float(dist.quantile(0.5))
    degraded_ok = _degraded_allowed(evaluator.cfg, cat, sev, booking)
    out: dict[str, Outcome] = {}

    def wait() -> Outcome:
        return evaluator.wait(ep, booking, importance, cat, sev)

    def act(action, room_id: str | None, at_hour: float) -> Outcome:
        if action == ActionType.RELOCATE and room_id:
            return evaluator.relocate(ep, room_id, at_hour)
        if action == ActionType.RESCHEDULE:
            return evaluator.reschedule(ep, importance)
        if action == ActionType.PROCEED_DEGRADED:
            return evaluator.wait(ep, booking, importance, cat, sev, degraded=True)
        return wait()

    # P1: severity-first (status-quo rule): severe faults are moved, minor ones waited for.
    if sev >= 4:
        room = _best_room(adapter, evaluator, ep, booking, 0.0)
        out["P1"] = (
            evaluator.relocate(ep, room, 0.0) if room else evaluator.reschedule(ep, importance)
        )
    else:
        out["P1"] = wait()
    # P2: always relocate when a feasible room exists; otherwise reschedule (a cautious rule).
    room = _best_room(adapter, evaluator, ep, booking, 0.0)
    out["P2"] = evaluator.relocate(ep, room, 0.0) if room else evaluator.reschedule(ep, importance)
    # P3: capacity-first: the largest feasible room; otherwise reschedule.
    room = _best_room(adapter, evaluator, ep, booking, 0.0, largest=True)
    out["P3"] = evaluator.relocate(ep, room, 0.0) if room else evaluator.reschedule(ep, importance)
    # P4: point estimate: wait iff the predicted median repair time fits in the slack;
    # otherwise the cheapest non-waiting action (deterministic costs).
    if median <= ep.slack:
        out["P4"] = wait()
    else:
        options: list[tuple[float, str, str | None]] = []
        room = _best_room(adapter, evaluator, ep, booking, 0.0)
        if room:
            options.append((evaluator.relocation_cost(ep, room, False), "relocate", room))
        options.append(
            (
                cm.reschedule_cost(importance, ep.attendees, evaluator.cfg.costs.reschedule),
                "reschedule",
                None,
            )
        )
        if degraded_ok:
            rule = evaluator.cfg.degraded.rule_for(cat)
            options.append(
                (rule.impact_factor * evaluator.failure(ep, importance), "degraded", None)
            )
        _, kind, room = min(options, key=lambda o: (o[0], o[1]))
        out["P4"] = (
            evaluator.relocate(ep, room, 0.0)
            if kind == "relocate" and room is not None
            else evaluator.reschedule(ep, importance)
            if kind == "reschedule"
            else evaluator.wait(ep, booking, importance, cat, sev, degraded=True)
        )
    # P5: production engine, decided once at the fault time.
    first = adapter.decide(ticket, booking, dist, ep, 0.0)
    out["P5"] = act(first.action, first.room_id, 0.0)
    # P6: same first decision, then periodic re-evaluation while waiting.
    out["P6"] = _reevaluated(first, ticket, booking, dist, ep, adapter, act, recheck_hours)
    # P7: oracle with the true duration and the same costs.
    if ep.true_hours <= ep.slack:
        out["P7"] = Outcome(0.0)
    else:
        options = [(evaluator.reschedule(ep, importance).cost, "reschedule", None)]
        room = _best_room(adapter, evaluator, ep, booking, 0.0)
        if room:
            options.append((evaluator.relocate(ep, room, 0.0).cost, "relocate", room))
        if degraded_ok:
            options.append(
                (
                    evaluator.wait(ep, booking, importance, cat, sev, degraded=True).cost,
                    "degraded",
                    None,
                )
            )
        options.append((wait().cost, "wait", None))
        _, kind, room = min(options, key=lambda o: (o[0], o[1]))
        out["P7"] = (
            evaluator.relocate(ep, room, 0.0)
            if kind == "relocate" and room is not None
            else evaluator.reschedule(ep, importance)
            if kind == "reschedule"
            else evaluator.wait(ep, booking, importance, cat, sev, degraded=True)
            if kind == "degraded"
            else wait()
        )
    return out


def _reevaluated(first, ticket, booking, dist, ep, adapter, act, recheck_hours) -> Outcome:
    stay = (ActionType.REPAIR, ActionType.PROCEED_DEGRADED)
    if first.action not in stay:
        return act(first.action, first.room_id, 0.0)
    t = recheck_hours
    while t < ep.slack:
        if ep.true_hours <= t:  # repair observed complete at this check
            return act(first.action, None, 0.0)
        rec = adapter.decide(ticket, booking, dist, ep, t)
        if rec.action not in stay:
            return act(rec.action, rec.room_id, t)
        t += recheck_hours
    return act(first.action, None, 0.0)


def _degraded_allowed(cfg: EngineConfig, category: str, severity: int, booking: Booking) -> bool:
    rule = cfg.degraded.rule_for(category)
    if not rule.allowed or severity > rule.max_severity:
        return False
    return not (set(cfg.equipment_disabled_by(category)) & set(booking.required_equipment))


# =========================================================================== study


def simulation_config(base: EngineConfig, failure_factor: float) -> EngineConfig:
    data = base.model_dump()
    data["project_root"] = base.project_root
    data["costs"]["failure"]["base"] = base.costs.failure.base * failure_factor
    data["degraded"]["rules"] = SIM_DEGRADED_RULES
    data["category_equipment"] = SIM_CATEGORY_EQUIPMENT
    return EngineConfig.model_validate(data)


def run_scenario(args: tuple[str, Scenario, int, int, str, str]) -> dict[str, Any]:
    import logging

    logging.disable(logging.INFO)
    source_name, scenario, n_reps, n_episodes, results_dir, config_path = args
    source = SOURCES[source_name]
    base_cfg = load_config(config_path)
    cfg = simulation_config(base_cfg, scenario.failure_cost)
    pool = filter_pool(load_pool(Path(results_dir), source.dataset), scenario)
    adapter = EngineAdapter(cfg, pool.levels)
    evaluator = Evaluator(cfg, adapter)
    seed = base_cfg.reproducibility.random_seed
    metrics = (
        "cost",
        "cancelled",
        "emergency",
        "relocated",
        "unnecessary_relocation",
        "rescheduled",
        "degraded_used",
        "attendee_minutes",
    )
    reps: dict[str, dict[str, list[float]]] = {p: {m: [] for m in metrics} for p in POLICIES}
    p_ready_rates, emergency_success = [], []
    for r in range(n_reps):
        # Same seed sequence in every scenario = common random numbers across policies.
        rng = np.random.default_rng([seed, r])
        outcomes = []
        for _ in range(n_episodes):
            ep = make_episode(rng, pool, scenario, source)
            outcomes.append(
                run_episode(ep, pool, adapter, evaluator, source.recheck_hours[scenario.recheck])
            )
            p_ready_rates.append(ep.true_hours <= ep.slack)
        for p in POLICIES:
            for m in metrics:
                reps[p][m].append(float(np.mean([float(getattr(o[p], m)) for o in outcomes])))
        failed_waits = [o["P1"] for o in outcomes if o["P1"].emergency or o["P1"].cancelled]
        if failed_waits:
            emergency_success.append(np.mean([o.emergency for o in failed_waits]))
    return {
        "scenario": asdict(scenario),
        "source": source_name,
        "pool_size": int(len(pool.true_hours)),
        "replications": n_reps,
        "episodes_per_replication": n_episodes,
        "share_repaired_before_booking": float(np.mean(p_ready_rates)),
        "realised_emergency_success_rate_P1": float(np.mean(emergency_success))
        if emergency_success
        else None,
        "per_replication": reps,
    }


CONFIRMATORY = (("P4", "P5"), ("P5", "P6"), ("P1", "P6"), ("P2", "P6"))


def summarise_scenario(res: dict[str, Any]) -> dict[str, Any]:
    reps = res["per_replication"]
    table: dict[str, dict[str, Any]] = {}
    for p in POLICIES:
        cost = np.array(reps[p]["cost"])
        table[p] = {
            "mean_cost": float(cost.mean()),
            "cost_ci": paired_t(cost),
            **{m: float(np.mean(reps[p][m])) for m in reps[p] if m != "cost"},
        }
    contrasts = {}
    for a, b in (*CONFIRMATORY, ("P6", "P7"), ("P3", "P6")):
        diff = np.array(reps[b]["cost"]) - np.array(reps[a]["cost"])  # B - A: negative favours B
        contrasts[f"{b}-{a}"] = paired_t(diff)
    adjusted = holm({f"{b}-{a}": contrasts[f"{b}-{a}"]["p"] for a, b in CONFIRMATORY})
    for k, v in adjusted.items():
        contrasts[k].update(v)
    base = table["P1"]["mean_cost"]
    oracle = table["P7"]["mean_cost"]
    gap = {
        p: (base - table[p]["mean_cost"]) / (base - oracle) * 100 if base != oracle else None
        for p in POLICIES
    }
    return {"policies": table, "contrasts": contrasts, "oracle_gap_closure_vs_P1": gap}


def run_simulation_study(
    cfg: EngineConfig,
    out_dir: Path,
    *,
    quick: bool = False,
    sources: tuple[str, ...] = ("D2", "D1"),
    workers: int = 8,
) -> dict[str, Any]:
    n_reps, n_eps = (5, 60) if quick else (30, 400)
    jobs = []
    for source in sources:
        grid = scenario_grid() if source == "D2" else [Scenario("base")]
        if quick:
            grid = grid[:3]
        for sc in grid:
            jobs.append(
                (
                    source,
                    sc,
                    n_reps,
                    n_eps,
                    str(out_dir),
                    str(cfg.project_root / "config" / "engine.toml"),
                )
            )
    t0 = time.time()
    with ProcessPoolExecutor(max_workers=workers) as pool:
        raw = list(pool.map(run_scenario, jobs))
    results = []
    for res in raw:
        results.append({**res, "summary": summarise_scenario(res)})
    report = {
        "design": {
            "replications": n_reps,
            "episodes_per_replication": n_eps,
            "sources": {k: asdict(v) for k, v in SOURCES.items() if k in sources},
            "background_busy_probability": BACKGROUND_BUSY,
            "candidate_rooms": N_CANDIDATE_ROOMS,
            "emergency_delay_minutes": EMERGENCY_DELAY_MIN,
            "confirmatory_contrasts": [f"{b}-{a}" for a, b in CONFIRMATORY],
            "oracle_gap_baseline": "P1 (severity-first)",
            "seed": cfg.reproducibility.random_seed,
            "degraded_rules": SIM_DEGRADED_RULES,
            "category_equipment": SIM_CATEGORY_EQUIPMENT,
            "seconds": round(time.time() - t0, 1),
        },
        "scenarios": results,
        "summary": {
            f"{r['source']}/{r['scenario']['name']}": {
                p: round(r["summary"]["policies"][p]["mean_cost"], 3) for p in POLICIES
            }
            for r in results
        },
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    name = "simulation_quick.json" if quick else "simulation.json"
    (out_dir / name).write_text(json.dumps(report, indent=2, default=str))
    return report


__all__ = ["Scenario", "run_simulation_study", "scenario_grid", "Callable"]
