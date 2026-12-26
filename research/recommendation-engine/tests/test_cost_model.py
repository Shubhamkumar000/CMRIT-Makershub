"""Cost formulas, tested independently with hand-computed values (spec sections 13-14).

Worked example used throughout: importance 4, 40 attendees, q = 0.8.
"""

from __future__ import annotations

import pytest

from recommendation_engine.decision import cost_model as cm


@pytest.fixture
def costs(config):
    return config.costs


def test_failure_cost(costs):
    # 10 * 4 * (1 + 40/20) = 120
    assert cm.failure_cost(4, 40, costs.failure) == pytest.approx(120.0)
    # 10 * 1 * (1 + 8/20) = 14
    assert cm.failure_cost(1, 8, costs.failure) == pytest.approx(14.0)


def test_reschedule_cost(costs):
    # 4 * 4 + 0.1 * 40 = 20
    assert cm.reschedule_cost(4, 40, costs.reschedule) == pytest.approx(20.0)
    assert cm.reschedule_cost(2, 6, costs.reschedule) == pytest.approx(8.6)


def test_emergency_cost(costs):
    # 3 + 0.05 * 40 = 5
    assert cm.emergency_cost(40, costs.emergency) == pytest.approx(5.0)


def test_spare_capacity_share():
    assert cm.spare_capacity_share(60, 40) == pytest.approx(1 / 3)
    assert cm.spare_capacity_share(40, 40) == 0.0
    with pytest.raises(ValueError):
        cm.spare_capacity_share(30, 40)


@pytest.mark.parametrize(
    ("hours", "expected"), [(0.99, True), (1.0, False), (4.0, False), (0.0, True), (-0.5, True)]
)
def test_short_notice_means_strictly_under_threshold(hours, expected):
    assert cm.is_short_notice(hours, 1.0) is expected


def test_relocation_cost_room_b(costs):
    # 1 + 0.02*40 + 2*(20/60) + 0.5*|2-1| + 1.5*0 = 2.96667
    r = cm.relocation_cost(
        attendees=40, capacity=60, floor_difference=1, short_notice=False, cfg=costs.relocation
    )
    assert r.total == pytest.approx(1 + 0.8 + 2 / 3 + 0.5)
    assert r.terms == pytest.approx(
        {
            "base": 1.0,
            "attendees": 0.8,
            "spare_capacity": 2 / 3,
            "floor_difference": 0.5,
            "short_notice": 0.0,
            "distance": 0.0,
        }
    )


def test_relocation_short_notice_adds_penalty(costs):
    kwargs = dict(attendees=40, capacity=45, floor_difference=0, cfg=costs.relocation)
    normal = cm.relocation_cost(short_notice=False, **kwargs).total
    urgent = cm.relocation_cost(short_notice=True, **kwargs).total
    assert urgent - normal == pytest.approx(1.5)
    assert normal == pytest.approx(1 + 0.8 + 2 * 5 / 45)


def test_floor_difference_is_absolute(costs):
    kwargs = dict(attendees=10, capacity=10, short_notice=False, cfg=costs.relocation)
    assert cm.relocation_cost(floor_difference=-2, **kwargs).total == pytest.approx(
        cm.relocation_cost(floor_difference=2, **kwargs).total
    )


def test_distance_term_is_off_by_default_and_configurable(costs):
    kwargs = dict(attendees=10, capacity=10, floor_difference=0, short_notice=False)
    base = cm.relocation_cost(cfg=costs.relocation, distance_m=500, **kwargs).total
    assert base == pytest.approx(1 + 0.2)
    weighted = costs.relocation.model_copy(update={"distance_weight_per_100m": 0.1})
    assert cm.relocation_cost(cfg=weighted, distance_m=500, **kwargs).total == pytest.approx(1.7)


def test_fallback_cost(costs):
    # q*(C_reloc_urgent + C_emerg) + (1-q)*C_fail with C_reloc_urgent = 2.96667 + 1.5
    reloc = 1 + 0.8 + 2 / 3 + 0.5 + 1.5
    expected = 0.8 * (reloc + 5.0) + 0.2 * 120.0
    got = cm.fallback_cost(
        emergency_success_probability=0.8,
        fallback_relocation_cost=reloc,
        emergency=5.0,
        failure=120.0,
    )
    assert got == pytest.approx(expected)
    assert got == pytest.approx(31.5733, abs=1e-4)


def test_fallback_without_any_room_is_failure_cost():
    got = cm.fallback_cost(
        emergency_success_probability=0.8,
        fallback_relocation_cost=None,
        emergency=5.0,
        failure=120.0,
    )
    assert got == 120.0


@pytest.mark.parametrize(("q", "expected"), [(0.0, 120.0), (1.0, 3.0 + 5.0)])
def test_fallback_extremes(q, expected):
    got = cm.fallback_cost(
        emergency_success_probability=q, fallback_relocation_cost=3.0, emergency=5.0, failure=120.0
    )
    assert got == pytest.approx(expected)


def test_repair_expected_cost():
    assert cm.repair_expected_cost(0.61, 31.5733) == pytest.approx(0.39 * 31.5733)
    assert cm.repair_expected_cost(1.0, 99.0) == 0.0
    assert cm.repair_expected_cost(0.0, 99.0) == 99.0


def test_degraded_expected_cost():
    # (1 - 0.4) * 0.15 * 120 = 10.8
    assert cm.degraded_expected_cost(0.4, 0.15, 120.0) == pytest.approx(10.8)


@pytest.mark.parametrize("bad", [-0.01, 1.01])
def test_probabilities_validated(bad):
    with pytest.raises(ValueError):
        cm.repair_expected_cost(bad, 10.0)
    with pytest.raises(ValueError):
        cm.degraded_expected_cost(0.5, bad, 10.0)
    with pytest.raises(ValueError):
        cm.fallback_cost(
            emergency_success_probability=bad, fallback_relocation_cost=1, emergency=1, failure=1
        )


def test_break_even_probability():
    # 1 - 2.96667 / 31.5733 = 0.90604
    assert cm.break_even_probability(31.5733, 2.96667) == pytest.approx(0.90604, abs=1e-5)
    # at p*, waiting costs exactly the alternative
    p_star = cm.break_even_probability(31.5733, 2.96667)
    assert cm.repair_expected_cost(p_star, 31.5733) == pytest.approx(2.96667)


def test_break_even_edge_cases():
    assert cm.break_even_probability(10.0, 20.0) == 0.0  # waiting always cheaper
    assert cm.break_even_probability(0.0, 5.0) is None
