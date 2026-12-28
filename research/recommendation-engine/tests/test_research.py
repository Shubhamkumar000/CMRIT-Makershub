"""Research-experiment code: statistics helpers, splits, censoring, and simulator invariants."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from recommendation_engine.evaluation.metrics import concordance_index
from recommendation_engine.research.benchmark import chronological_split, snap_up
from recommendation_engine.research.censoring import administrative_censoring
from recommendation_engine.research.simulation import (
    POLICIES,
    SOURCES,
    EngineAdapter,
    Evaluator,
    Scenario,
    TicketPool,
    make_episode,
    run_episode,
    scenario_grid,
    simulation_config,
)
from recommendation_engine.research.stats import harrell_c_uncensored, holm, paired_t

# ----------------------------------------------------------------------------- statistics


@pytest.mark.parametrize("seed", [0, 1, 2])
def test_fast_c_index_equals_sksurv(seed):
    rng = np.random.default_rng(seed)
    y = np.round(rng.exponential(5.0, 800), 1)  # ties in durations
    pred = np.round(y * rng.lognormal(0, 0.6, 800), 0)  # ties in predictions
    expected = concordance_index(y, np.ones(len(y)), -pred)
    assert harrell_c_uncensored(y, pred) == pytest.approx(expected, abs=1e-12)


def test_holm_adjustment():
    adjusted = holm({"a": 0.01, "b": 0.04, "c": 0.03})
    assert adjusted["a"]["p_holm"] == pytest.approx(0.03)
    assert adjusted["c"]["p_holm"] == pytest.approx(0.06)
    assert adjusted["b"]["p_holm"] == pytest.approx(0.06)  # monotone step-down
    assert adjusted["a"]["reject"] and not adjusted["b"]["reject"]


def test_paired_t():
    r = paired_t([1.0, 2.0, 3.0, 4.0])
    assert r["mean"] == 2.5 and r["lo"] < 2.5 < r["hi"] and 0 < r["p"] < 0.05


# ----------------------------------------------------------------------------- data handling


def _frame(n: int, groups: tuple[str, ...] = ("A",)) -> pd.DataFrame:
    rows = []
    for g in groups:
        start = pd.Timestamp("2020-01-01") if g == "A" else pd.Timestamp("2015-01-01")
        for i in range(n):
            rows.append(
                {
                    "ticket_id": f"{g}{i}",
                    "created_at": start + pd.Timedelta(hours=float(i)),
                    "repair_hours": 5.0 + i % 7,
                    "university": g,
                }
            )
    return pd.DataFrame(rows)


def test_chronological_split_is_ordered_and_disjoint():
    split = chronological_split(_frame(100))
    assert (len(split.train), len(split.calibration), len(split.test)) == (60, 15, 25)
    assert split.train["created_at"].max() < split.calibration["created_at"].min()
    assert split.calibration["created_at"].max() < split.test["created_at"].min()


def test_grouped_split_applies_fractions_within_each_group():
    split = chronological_split(_frame(100, ("A", "B")), group_column="university")
    for part, expected in ((split.train, 60), (split.calibration, 15), (split.test, 25)):
        assert (part["university"].value_counts() == expected).all()


def test_administrative_censoring_at_training_cutoff():
    train = _frame(10)
    durations, observed = administrative_censoring(train, None)
    cutoff = train["created_at"].max()
    finished = train["created_at"] + pd.to_timedelta(train["repair_hours"], unit="h")
    assert list(observed) == list((finished <= cutoff).astype(int))
    censored = observed == 0
    expected = (cutoff - train["created_at"][censored]).dt.total_seconds() / 3600
    assert np.allclose(durations[censored], np.maximum(expected, 1e-3))


def test_snap_up_never_shortens():
    grid = np.array([1.0, 2.0, 4.0, 8.0])
    assert list(snap_up(np.array([0.5, 1.0, 1.1, 7.9, 9.0]), grid)) == [1.0, 1.0, 2.0, 8.0, 8.0]


# ----------------------------------------------------------------------------- simulator


@pytest.fixture(scope="module")
def pool() -> TicketPool:
    rng = np.random.default_rng(3)
    levels = [round(0.05 * k, 2) for k in range(1, 20)]
    n = 300
    mu = rng.normal(3.5, 1.0, n)
    from scipy.stats import norm

    q = np.exp(mu[:, None] + 0.9 * norm.ppf(levels)[None, :])
    true = np.exp(mu + rng.normal(0, 0.9, n))
    return TicketPool(
        levels=levels,
        true_hours=true,
        quantiles=q,
        category=np.array(rng.choice(["HVAC", "Electrical", "Plumbing"], n), dtype=object),
        severity=rng.choice([2, 3, 4], n),
        log_width_80=np.full(n, 1.0),
        workload_rank=rng.random(n),
    )


@pytest.mark.parametrize("scenario", [Scenario("base"), Scenario("scarce", rooms="scarce")])
def test_oracle_is_a_lower_bound_in_every_episode(config, pool, scenario):
    cfg = simulation_config(config, 1.0)
    adapter = EngineAdapter(cfg, pool.levels)
    evaluator = Evaluator(cfg, adapter)
    rng = np.random.default_rng(11)
    for _ in range(80):
        ep = make_episode(rng, pool, scenario, SOURCES["D2"])
        out = run_episode(ep, pool, adapter, evaluator, 8.0)
        assert set(out) == set(POLICIES)
        for p in POLICIES:
            assert out[p].cost >= 0
            assert out[p].cost >= out["P7"].cost - 1e-9, (p, out[p], out["P7"])
        if ep.true_hours <= ep.slack:
            assert out["P7"].cost == 0.0


def test_episodes_are_reproducible(config, pool):
    cfg = simulation_config(config, 1.0)
    adapter = EngineAdapter(cfg, pool.levels)
    evaluator = Evaluator(cfg, adapter)

    def run(seed):
        rng = np.random.default_rng(seed)
        return [
            {
                p: o.cost
                for p, o in run_episode(
                    make_episode(rng, pool, Scenario("b"), SOURCES["D2"]),
                    pool,
                    adapter,
                    evaluator,
                    8.0,
                ).items()
            }
            for _ in range(20)
        ]

    assert run(5) == run(5)


def test_scenario_grid_is_one_factor_at_a_time():
    grid = scenario_grid()
    base = grid[0]
    assert base.name == "base" and len(grid) == 14
    for sc in grid[1:]:
        diffs = [
            f
            for f in (
                "demand",
                "slack",
                "rooms",
                "dispersion",
                "tech_load",
                "failure_cost",
                "recheck",
            )
            if getattr(sc, f) != getattr(base, f)
        ]
        assert len(diffs) == 1, sc
    assert replace(base, name="x").demand == "medium"
