"""Configuration layer.

All tunable values (cost weights, event importance, degraded-operation rules, model selection,
seeds, paths, hyper-parameters) live in ``config/engine.toml``. This module loads that file into
typed, validated, immutable Pydantic models. No other module may hard-code these values.

Config file resolution order:

1. the ``path`` argument of :func:`load_config`
2. the ``RECENGINE_CONFIG_PATH`` environment variable (or ``.env``)
3. ``<project_root>/config/engine.toml``
"""

from __future__ import annotations

import hashlib
import json
import tomllib
from functools import lru_cache
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from recommendation_engine.schemas.common import ActionType, normalize_token
from recommendation_engine.schemas.features import FeatureVector

DEFAULT_PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG_RELATIVE = Path("config") / "engine.toml"

# Names the prediction registry understands. Kept here so config typos fail at load time.
KNOWN_REPAIR_TIME_MODELS: tuple[str, ...] = (
    "per_category_baseline",
    "decision_tree",
    "lightgbm_quantile",
    "ngboost",
    "random_survival_forest",
)


class RuntimeSettings(BaseSettings):
    """Environment overrides (prefix ``RECENGINE_``). Not for cost weights or rules."""

    model_config = SettingsConfigDict(env_prefix="RECENGINE_", env_file=".env", extra="ignore")

    project_root: Path = DEFAULT_PROJECT_ROOT
    config_path: Path | None = None
    models_dir: Path | None = None
    log_level: str | None = None


class _Section(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


# --------------------------------------------------------------------------- sections


class MetaConfig(_Section):
    config_version: str
    description: str = ""


class ReproducibilityConfig(_Section):
    random_seed: int = Field(ge=0)


class TimeConfig(_Section):
    short_notice_threshold_hours: float = Field(gt=0)
    booking_horizon_hours: float = Field(gt=0)
    facility_timezone: str = "UTC"

    @field_validator("facility_timezone")
    @classmethod
    def _valid_zone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"unknown IANA timezone {value!r}") from exc
        return value

    @property
    def zone(self) -> ZoneInfo:
        return ZoneInfo(self.facility_timezone)


class ReevaluationConfig(_Section):
    recommended_interval_minutes: int = Field(gt=0)


class FailureCostConfig(_Section):
    base: float = Field(ge=0)
    attendee_scale: float = Field(gt=0)


class RescheduleCostConfig(_Section):
    importance_weight: float = Field(ge=0)
    attendee_weight: float = Field(ge=0)


class RelocationCostConfig(_Section):
    base: float = Field(ge=0)
    attendee_weight: float = Field(ge=0)
    spare_capacity_weight: float = Field(ge=0)
    floor_difference_weight: float = Field(ge=0)
    short_notice_penalty: float = Field(ge=0)
    distance_weight_per_100m: float = Field(ge=0)


class EmergencyCostConfig(_Section):
    base: float = Field(ge=0)
    attendee_weight: float = Field(ge=0)


class FallbackCostConfig(_Section):
    emergency_success_probability: float = Field(ge=0, le=1)
    fallback_relocation_is_short_notice: bool


class CostConfig(_Section):
    failure: FailureCostConfig
    reschedule: RescheduleCostConfig
    relocation: RelocationCostConfig
    emergency: EmergencyCostConfig
    fallback: FallbackCostConfig


class DegradedRule(_Section):
    allowed: bool
    max_severity: int = Field(ge=1, le=5)
    impact_factor: float = Field(ge=0, le=1)


class DegradedConfig(_Section):
    default_rule: DegradedRule
    rules: dict[str, DegradedRule] = Field(default_factory=dict)

    @field_validator("rules", mode="before")
    @classmethod
    def _normalise_keys(cls, value: Any) -> Any:
        if isinstance(value, dict):
            return {normalize_token(k): v for k, v in value.items()}
        return value

    def rule_for(self, category: str | None) -> DegradedRule:
        if category is None:
            return self.default_rule
        return self.rules.get(normalize_token(category), self.default_rule)


class DecisionConfig(_Section):
    tie_break_order: list[ActionType]
    cost_decimals: int = Field(ge=0, le=10)

    @field_validator("tie_break_order")
    @classmethod
    def _complete_order(cls, value: list[ActionType]) -> list[ActionType]:
        if len(value) != len(set(value)) or set(value) != set(ActionType):
            raise ValueError(
                f"tie_break_order must list each action exactly once: {list(ActionType)}"
            )
        return value


class PredictionConfig(_Section):
    primary_model: str
    fallback_chain: list[str] = Field(min_length=1)
    use_calibration: bool
    quantile_levels: list[float] = Field(min_length=3)
    interval_lower: float = Field(gt=0, lt=1)
    interval_upper: float = Field(gt=0, lt=1)
    condition_on_elapsed: bool
    min_repair_hours: float = Field(gt=0)

    @model_validator(mode="after")
    def _validate(self) -> PredictionConfig:
        unknown = {self.primary_model, *self.fallback_chain} - set(KNOWN_REPAIR_TIME_MODELS)
        if unknown:
            raise ValueError(
                f"unknown model(s) {sorted(unknown)}; known: {KNOWN_REPAIR_TIME_MODELS}"
            )
        if self.fallback_chain[0] != self.primary_model:
            raise ValueError("fallback_chain must start with primary_model")
        if len(set(self.fallback_chain)) != len(self.fallback_chain):
            raise ValueError("fallback_chain contains duplicates")
        levels = self.quantile_levels
        if any(not 0 < q < 1 for q in levels) or levels != sorted(set(levels)):
            raise ValueError("quantile_levels must be strictly increasing values in (0, 1)")
        for required in (0.5, self.interval_lower, self.interval_upper):
            if required not in levels:
                raise ValueError(f"quantile_levels must include {required}")
        if not self.interval_lower < 0.5 < self.interval_upper:
            raise ValueError("require interval_lower < 0.5 < interval_upper")
        return self

    @property
    def interval_level(self) -> float:
        return round(self.interval_upper - self.interval_lower, 10)


class ClassifierConfig(_Section):
    enabled: bool
    min_confidence: float = Field(ge=0, le=1)


class FeatureConfig(_Section):
    categorical: list[str]
    numeric: list[str]

    @model_validator(mode="after")
    def _known_columns(self) -> FeatureConfig:
        allowed = set(FeatureVector.model_fields) - {"description"}
        unknown = set(self.categorical + self.numeric) - allowed
        if unknown:
            raise ValueError(f"unknown feature(s) {sorted(unknown)}; allowed: {sorted(allowed)}")
        if set(self.categorical) & set(self.numeric):
            raise ValueError("a feature cannot be both categorical and numeric")
        return self

    @property
    def columns(self) -> list[str]:
        return [*self.categorical, *self.numeric]


class SplitConfig(_Section):
    train_fraction: float = Field(gt=0, lt=1)
    calibration_fraction: float = Field(gt=0, lt=1)
    test_fraction: float = Field(gt=0, lt=1)

    @model_validator(mode="after")
    def _sums_to_one(self) -> SplitConfig:
        total = self.train_fraction + self.calibration_fraction + self.test_fraction
        if abs(total - 1.0) > 1e-9:
            raise ValueError(f"split fractions must sum to 1, got {total}")
        return self


class EvaluationConfig(_Section):
    readiness_horizons_hours: list[float] = Field(min_length=1)

    @field_validator("readiness_horizons_hours")
    @classmethod
    def _positive(cls, value: list[float]) -> list[float]:
        if any(h <= 0 for h in value):
            raise ValueError("readiness horizons must be positive")
        return value


class PathsConfig(_Section):
    models_dir: Path
    results_dir: Path
    sample_data_dir: Path
    examples_dir: Path
    training_data_file: Path
    feedback_log: Path


class FeedbackConfig(_Section):
    enabled: bool


class BaselineParams(_Section):
    min_category_samples: int = Field(ge=1)


class DecisionTreeParams(_Section):
    max_depth: int = Field(ge=1, le=10)
    min_samples_leaf: int = Field(ge=1)


class LightGBMParams(_Section):
    n_estimators: int = Field(ge=1)
    learning_rate: float = Field(gt=0)
    num_leaves: int = Field(ge=2)
    min_child_samples: int = Field(ge=1)


class NGBoostParams(_Section):
    n_estimators: int = Field(ge=1)
    learning_rate: float = Field(gt=0)
    minibatch_frac: float = Field(gt=0, le=1)


class SurvivalForestParams(_Section):
    n_estimators: int = Field(ge=1)
    min_samples_leaf: int = Field(ge=1)
    max_depth: int | None = Field(default=None, ge=1)
    time_resolution_hours: float = Field(gt=0)


class ClassifierParams(_Section):
    max_features: int = Field(ge=1)
    ngram_max: int = Field(ge=1, le=3)
    c: float = Field(gt=0)
    max_iter: int = Field(ge=1)


class ModelParams(_Section):
    baseline: BaselineParams
    decision_tree: DecisionTreeParams
    lightgbm: LightGBMParams
    ngboost: NGBoostParams
    random_survival_forest: SurvivalForestParams
    category_classifier: ClassifierParams


class LoggingConfig(_Section):
    level: str = "INFO"

    @field_validator("level")
    @classmethod
    def _valid_level(cls, value: str) -> str:
        value = value.upper()
        if value not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
            raise ValueError(f"invalid log level {value}")
        return value


# --------------------------------------------------------------------------- root


class EngineConfig(_Section):
    meta: MetaConfig
    reproducibility: ReproducibilityConfig
    time: TimeConfig
    reevaluation: ReevaluationConfig
    event_importance: dict[str, int]
    category_equipment: dict[str, list[str]]
    costs: CostConfig
    degraded: DegradedConfig
    decision: DecisionConfig
    prediction: PredictionConfig
    classifier: ClassifierConfig
    features: FeatureConfig
    split: SplitConfig
    evaluation: EvaluationConfig
    paths: PathsConfig
    feedback: FeedbackConfig
    models: ModelParams
    logging: LoggingConfig

    project_root: Path = Field(exclude=True)

    @field_validator("event_importance", mode="before")
    @classmethod
    def _normalise_importance(cls, value: Any) -> Any:
        if isinstance(value, dict):
            return {normalize_token(k): v for k, v in value.items()}
        return value

    @field_validator("event_importance")
    @classmethod
    def _importance_range(cls, value: dict[str, int]) -> dict[str, int]:
        bad = {k: v for k, v in value.items() if not 1 <= v <= 5}
        if bad:
            raise ValueError(f"event importance must be in 1..5: {bad}")
        return value

    @field_validator("category_equipment", mode="before")
    @classmethod
    def _normalise_equipment_map(cls, value: Any) -> Any:
        if isinstance(value, dict):
            return {
                normalize_token(k): sorted({normalize_token(e) for e in v})
                for k, v in value.items()
            }
        return value

    # ---- helpers

    def resolve_path(self, path: Path) -> Path:
        return path if path.is_absolute() else (self.project_root / path).resolve()

    @property
    def models_dir(self) -> Path:
        return self.resolve_path(self.paths.models_dir)

    @property
    def results_dir(self) -> Path:
        return self.resolve_path(self.paths.results_dir)

    @property
    def training_data_file(self) -> Path:
        return self.resolve_path(self.paths.training_data_file)

    @property
    def sample_data_dir(self) -> Path:
        return self.resolve_path(self.paths.sample_data_dir)

    @property
    def examples_dir(self) -> Path:
        return self.resolve_path(self.paths.examples_dir)

    @property
    def feedback_log(self) -> Path:
        return self.resolve_path(self.paths.feedback_log)

    def equipment_disabled_by(self, category: str | None) -> list[str]:
        if category is None:
            return []
        return self.category_equipment.get(normalize_token(category), [])

    def fingerprint(self) -> str:
        """Short hash of every decision-relevant setting (paths/project root excluded).

        Reported in each response so a recommendation can be traced to the exact config.
        """
        payload = self.model_dump(mode="json", exclude={"project_root", "paths"})
        digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
        return digest[:12]


# --------------------------------------------------------------------------- loading


def load_config(
    path: str | Path | None = None,
    *,
    settings: RuntimeSettings | None = None,
) -> EngineConfig:
    """Load and validate the engine configuration."""
    settings = settings or RuntimeSettings()
    project_root = settings.project_root.resolve()

    config_path = Path(path) if path is not None else settings.config_path
    if config_path is None:
        config_path = DEFAULT_CONFIG_RELATIVE
    if not config_path.is_absolute():
        config_path = project_root / config_path
    if not config_path.is_file():
        raise FileNotFoundError(f"engine config not found: {config_path}")

    with config_path.open("rb") as fh:
        raw: dict[str, Any] = tomllib.load(fh)

    if settings.models_dir is not None:
        raw.setdefault("paths", {})["models_dir"] = str(settings.models_dir)
    if settings.log_level is not None:
        raw.setdefault("logging", {})["level"] = settings.log_level

    return EngineConfig.model_validate({**raw, "project_root": project_root})


@lru_cache(maxsize=1)
def get_config() -> EngineConfig:
    """Process-wide cached configuration (call ``get_config.cache_clear()`` to reload)."""
    return load_config()
