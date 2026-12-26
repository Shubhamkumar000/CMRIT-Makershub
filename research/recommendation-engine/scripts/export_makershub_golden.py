"""Golden cases for the Makershub TypeScript port of the engine.

The Makershub API runs the decision layer and the repair-time distribution in TypeScript. This script computes the
same quantities with THIS (reference) implementation on random inputs and writes them to a JSON file that the
TypeScript tests compare against (|difference| < 1e-9, same action order):

  * scipy ndtr / ndtri,
  * InterpolatedQuantileDistribution cdf / quantile and readiness_probability (paper eq. 1, 3, 8),
  * ActionScorer + rank_actions: every expected cost, the ranking and the break-even probability (eq. 4-7).

Degraded operation is excluded from the decision cases (category POWER, never allowed) because Makershub uses its
own degraded rules; its formula (1 - p) * impact * C_fail is checked separately in TypeScript.

Usage:  python scripts/export_makershub_golden.py <output.json>
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta
from types import SimpleNamespace

import numpy as np
from scipy.special import ndtr, ndtri

from recommendation_engine.config import get_config
from recommendation_engine.decision.action_scorer import ActionScorer
from recommendation_engine.decision.base import DecisionContext, rank_actions
from recommendation_engine.prediction.distribution import (
    InterpolatedQuantileDistribution,
    readiness_probability,
)
from recommendation_engine.rooms.candidate_finder import CandidateResult
from recommendation_engine.schemas.common import ActionType
from recommendation_engine.schemas.facility import Facility

LEVELS = [round(0.05 * k, 2) for k in range(1, 20)]


def normal_cases(rng: np.random.Generator) -> dict:
    xs = [-8.5, -6.0, -4.2, -3.0, -1.0, -0.4, 0.0, 0.3, 0.47, 0.5, 1.7, 3.9, 4.1, 6.0, 9.0]
    xs += list(rng.normal(0, 2.5, 40))
    ps = [1e-12, 1e-6, 0.001, 0.02, 0.0243, 0.025, 0.1, 0.3, 0.5, 0.7, 0.975, 0.9757, 0.999, 1 - 1e-9]
    ps += list(rng.uniform(0, 1, 40))
    return {
        "ndtr": [[float(x), float(ndtr(x))] for x in xs],
        "ndtri": [[float(p), float(ndtri(p))] for p in ps],
    }


def distribution_cases(rng: np.random.Generator) -> list[dict]:
    cases = []
    for i in range(60):
        median = float(np.exp(rng.normal(1.0, 1.0)))
        sigma = float(rng.uniform(0.2, 1.6))
        q = median * np.exp(sigma * ndtri(np.asarray(LEVELS)))
        q = q * np.exp(rng.normal(0, 0.15, len(LEVELS)))  # crossing quantiles on purpose
        if i % 10 == 0:
            q[3:6] = q[3]  # ties
        dist = InterpolatedQuantileDistribution(LEVELS, q)
        ts = [0.0, 0.005, float(q.min()) * 0.5, float(np.median(q)), float(q.max()) * 2.0]
        ts += [float(t) for t in np.exp(rng.normal(1.0, 1.5, 6))]
        taus = [0.01, 0.05, 0.12, 0.5, 0.93, 0.95, 0.99]
        readiness = []
        for _ in range(6):
            left = float(rng.uniform(-1, 30))
            elapsed = float(rng.choice([0.0, rng.uniform(0, 20)]))
            r = readiness_probability(dist, left, elapsed)
            readiness.append([left, elapsed, r.probability])
        cases.append(
            {
                "levels": LEVELS,
                "values": [float(v) for v in q],
                "cdf": [[t, dist.cdf(t)] for t in ts],
                "quantile": [[t, dist.quantile(t)] for t in taus],
                "readiness": readiness,
            }
        )
    return cases


def decision_cases(rng: np.random.Generator) -> list[dict]:
    cfg = get_config()
    scorer = ActionScorer(cfg)
    order = [ActionType(a) for a in cfg.decision.tie_break_order]
    now = datetime(2026, 9, 24, 10, 0, 0)
    cases = []
    for _ in range(400):
        importance = int(rng.choice([1, 2, 4]))
        attendees = int(rng.integers(1, 120))
        hours_until = float(rng.choice([0.25, 0.9, 1.0, 1.5, 3.0, 24.0, 60.0]))
        p = float(rng.choice([0.0, 1.0, rng.uniform(0, 1), rng.uniform(0, 1)]))
        affected_floor = None if rng.uniform() < 0.2 else int(rng.integers(0, 4))
        rooms = []
        for k in range(int(rng.integers(0, 5))):
            capacity = attendees + int(rng.integers(0, 80))
            floor = None if rng.uniform() < 0.15 else int(rng.integers(0, 4))
            rooms.append(Facility(room_id=f"R{k}", capacity=capacity, floor=floor))
        affected = Facility(room_id="FAULTY", capacity=attendees, floor=affected_floor)
        candidates = CandidateResult(feasible=tuple(rooms), rejected=(), affected_room=affected)
        booking = SimpleNamespace(
            attendees=attendees,
            start_time=now + timedelta(hours=hours_until),
            required_equipment=[],
        )
        ticket = SimpleNamespace(status="OPEN", severity=5, category="POWER")
        prediction = SimpleNamespace(probability_ready=p)
        ctx = DecisionContext(
            ticket=ticket,
            booking=booking,
            importance=importance,
            prediction=prediction,
            candidates=candidates,
            evaluation_time=now,
            fault_category="POWER",
        )
        result = scorer.score(ctx)
        ranked = rank_actions(result.evaluations, order)
        cases.append(
            {
                "input": {
                    "p": p,
                    "importance": importance,
                    "attendees": attendees,
                    "hoursUntilStart": hours_until,
                    "faultFloor": affected_floor,
                    "candidates": [
                        {"id": r.room_id, "name": r.room_id, "seats": r.capacity, "floor": r.floor} for r in rooms
                    ],
                },
                "expected": {
                    "ranked": [
                        {
                            "action": {"REPAIR": "wait", "RELOCATE": "move", "RESCHEDULE": "reschedule"}[s.action.value],
                            "target": s.room_id,
                            "cost": s.expected_cost,
                        }
                        for s in ranked
                    ],
                    "breakEven": result.break_even_probability,
                },
            }
        )
    return cases


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else "makershub_golden.json"
    rng = np.random.default_rng(42)
    data = {
        "source": "recommendation-engine reference implementation (Python)",
        "normal": normal_cases(rng),
        "distributions": distribution_cases(rng),
        "decisions": decision_cases(rng),
    }
    with open(out, "w") as fh:
        json.dump(data, fh)
    print(f"wrote {out}: {len(data['distributions'])} distributions, {len(data['decisions'])} decisions")


if __name__ == "__main__":
    main()
