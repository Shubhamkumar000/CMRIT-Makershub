"""Configuration loading, validation and provenance."""

from __future__ import annotations

from pathlib import Path

import pytest
from pydantic import ValidationError

from recommendation_engine.config import (
    DEFAULT_PROJECT_ROOT,
    RuntimeSettings,
    load_config,
)
from recommendation_engine.schemas.common import ActionType

DEFAULT_TOML = (DEFAULT_PROJECT_ROOT / "config" / "engine.toml").read_text()


def _write_config(tmp_path: Path, old: str, new: str) -> Path:
    assert old in DEFAULT_TOML, f"fixture text not found: {old!r}"
    path = tmp_path / "engine.toml"
    path.write_text(DEFAULT_TOML.replace(old, new, 1))
    return path


def test_default_config_matches_research_prototype_weights(config):
    costs = config.costs
    assert (costs.failure.base, costs.failure.attendee_scale) == (10.0, 20.0)
    assert (costs.reschedule.importance_weight, costs.reschedule.attendee_weight) == (4.0, 0.1)
    r = costs.relocation
    assert (r.base, r.attendee_weight, r.spare_capacity_weight) == (1.0, 0.02, 2.0)
    assert (r.floor_difference_weight, r.short_notice_penalty) == (0.5, 1.5)
    assert r.distance_weight_per_100m == 0.0  # keeps the spec formula exact by default
    assert (costs.emergency.base, costs.emergency.attendee_weight) == (3.0, 0.05)
    assert config.time.short_notice_threshold_hours == 1.0


def test_default_event_importance_mapping(config):
    assert config.event_importance == {
        "TEAM_MEETING": 1,
        "MENTOR_SESSION": 2,
        "WORKSHOP": 2,
        "INVESTOR_PITCH": 4,
    }


def test_temporal_split_fractions(config):
    s = config.split
    assert (s.train_fraction, s.calibration_fraction, s.test_fraction) == (0.60, 0.15, 0.25)


def test_approved_assumptions_are_configurable(config):
    assert config.costs.fallback.emergency_success_probability == 0.8  # D1 placeholder
    assert config.costs.fallback.fallback_relocation_is_short_notice is True


def test_prediction_defaults(config):
    p = config.prediction
    assert p.primary_model == "lightgbm_quantile"
    assert p.fallback_chain == ["lightgbm_quantile", "ngboost", "per_category_baseline"]
    assert p.quantile_levels == [round(0.05 * k, 2) for k in range(1, 20)]  # research: 0.05..0.95
    assert (p.interval_lower, p.interval_upper) == (0.05, 0.95)
    assert p.interval_level == pytest.approx(0.9)


def test_degraded_rules(config):
    assert config.degraded.rule_for("lighting").allowed is True
    assert config.degraded.rule_for("POWER").allowed is False
    assert config.degraded.rule_for("SOMETHING_NEW") == config.degraded.default_rule
    assert config.degraded.rule_for(None).allowed is False


def test_category_equipment_normalised(config):
    assert config.equipment_disabled_by("projector") == ["PROJECTOR"]
    assert config.equipment_disabled_by("LIGHTING") == []
    assert config.equipment_disabled_by(None) == []


def test_tie_break_order_is_complete(config):
    assert set(config.decision.tie_break_order) == set(ActionType)


def test_paths_resolve_against_project_root(config):
    assert config.models_dir == (DEFAULT_PROJECT_ROOT / "models").resolve()
    assert config.feedback_log.name == "feedback.jsonl"


def test_fingerprint_is_stable_and_sensitive(tmp_path):
    a, b = load_config(), load_config()
    assert a.fingerprint() == b.fingerprint()
    changed = load_config(_write_config(tmp_path, "attendee_scale = 20.0", "attendee_scale = 25.0"))
    assert changed.fingerprint() != a.fingerprint()


def test_fingerprint_ignores_paths(tmp_path):
    moved = load_config(
        _write_config(tmp_path, 'models_dir = "models"', 'models_dir = "elsewhere"')
    )
    assert moved.fingerprint() == load_config().fingerprint()


@pytest.mark.parametrize(
    ("old", "new", "message"),
    [
        ("test_fraction = 0.25", "test_fraction = 0.30", "sum to 1"),
        (
            'primary_model = "lightgbm_quantile"',
            'primary_model = "gpt_predictor"',
            "unknown model",
        ),
        (
            'fallback_chain = ["lightgbm_quantile", "ngboost", "per_category_baseline"]',
            'fallback_chain = ["ngboost", "lightgbm_quantile"]',
            "must start with primary_model",
        ),
        (
            'tie_break_order = ["REPAIR", "PROCEED_DEGRADED", "RELOCATE", "RESCHEDULE"]',
            'tie_break_order = ["REPAIR", "RELOCATE"]',
            "exactly once",
        ),
        ("emergency_success_probability = 0.8", "emergency_success_probability = 1.5", "less"),
        (
            "0.45, 0.50,\n",
            "0.45,\n",
            "must include 0.5",
        ),
        ("INVESTOR_PITCH = 4", "INVESTOR_PITCH = 9", "1..5"),
        ('    "workload_ratio",', '    "workload_ratio", "future_leak",', "unknown feature"),
    ],
)
def test_invalid_config_rejected(tmp_path, old, new, message):
    with pytest.raises(ValidationError, match=message):
        load_config(_write_config(tmp_path, old, new))


def test_unknown_config_key_rejected(tmp_path):
    with pytest.raises(ValidationError, match="Extra inputs"):
        load_config(_write_config(tmp_path, "base = 10.0", "base = 10.0\nbasee = 11.0"))


def test_missing_config_file(tmp_path):
    with pytest.raises(FileNotFoundError):
        load_config(tmp_path / "nope.toml")


def test_runtime_settings_override_models_dir_and_log_level(tmp_path):
    settings = RuntimeSettings(models_dir=tmp_path / "m", log_level="debug")
    cfg = load_config(settings=settings)
    assert cfg.models_dir == tmp_path / "m"
    assert cfg.logging.level == "DEBUG"


def test_config_path_from_environment(tmp_path, monkeypatch):
    path = _write_config(tmp_path, 'config_version = "prototype-v1"', 'config_version = "env-test"')
    monkeypatch.setenv("RECENGINE_CONFIG_PATH", str(path))
    assert load_config().meta.config_version == "env-test"


def test_config_is_immutable(config):
    with pytest.raises(ValidationError):
        config.costs.failure.base = 99.0  # type: ignore[misc]
