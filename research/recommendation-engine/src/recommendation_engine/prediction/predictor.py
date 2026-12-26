"""Unified repair-time predictor: model registry, fallback chain, calibration, summary.

This is the only prediction entry point used by the service. It turns whichever model is
available into a model-agnostic :class:`RepairTimePrediction`, and it always reports which model
was requested, which was used, and why a fallback happened.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from dataclasses import dataclass

from recommendation_engine.config import KNOWN_REPAIR_TIME_MODELS, PredictionConfig
from recommendation_engine.prediction.base import (
    DistributionCalibrator,
    ModelUnavailableError,
    RepairTimeDistribution,
    RepairTimeModel,
)
from recommendation_engine.prediction.distribution import readiness_probability
from recommendation_engine.schemas.features import FeatureVector
from recommendation_engine.schemas.prediction import (
    ModelRole,
    ModelStatus,
    RepairTimePrediction,
    quantile_key,
)
from recommendation_engine.utils.logging import get_logger, log_event

logger = get_logger(__name__)

ModelLoader = Callable[[], RepairTimeModel]
CalibratorLoader = Callable[[], DistributionCalibrator]


@dataclass
class _Slot:
    loader: ModelLoader
    role: ModelRole
    description: str
    model: RepairTimeModel | None = None
    error: str | None = None
    attempted: bool = False


class ModelRegistry:
    """Named, lazily loaded repair-time models. Load results (success or failure) are cached."""

    def __init__(self) -> None:
        self._slots: dict[str, _Slot] = {}
        self._lock = threading.Lock()  # the API serves requests from a thread pool

    def register(
        self, name: str, loader: ModelLoader, *, role: ModelRole, description: str = ""
    ) -> None:
        if name in self._slots:
            raise ValueError(f"model {name!r} already registered")
        self._slots[name] = _Slot(loader=loader, role=role, description=description)

    def names(self) -> list[str]:
        return list(self._slots)

    def __contains__(self, name: object) -> bool:
        return name in self._slots

    def get(self, name: str) -> RepairTimeModel:
        slot = self._slots.get(name)
        if slot is None:
            raise ModelUnavailableError(name, "no implementation registered")
        with self._lock:
            if not slot.attempted:
                slot.attempted = True
                try:
                    slot.model = slot.loader()
                except ModelUnavailableError as exc:
                    slot.error = exc.reason
                except Exception as exc:  # import errors, corrupt artifacts, missing libomp...
                    slot.error = f"failed to load ({type(exc).__name__}: {exc})"
                    logger.warning("model %s failed to load", name, exc_info=True)
        if slot.model is None:
            raise ModelUnavailableError(name, slot.error or "unavailable")
        return slot.model

    def status(self, fallback_chain: list[str]) -> list[ModelStatus]:
        statuses = []
        for name, slot in self._slots.items():
            try:
                self.get(name)
                available, reason = True, None
            except ModelUnavailableError as exc:
                available, reason = False, exc.reason
            statuses.append(
                ModelStatus(
                    name=name,
                    role=slot.role,
                    available=available,
                    in_fallback_chain=name in fallback_chain,
                    reason=reason,
                    description=slot.description,
                )
            )
        return statuses

    def reset(self) -> None:
        """Forget cached load results (e.g. after retraining)."""
        for slot in self._slots.values():
            slot.model, slot.error, slot.attempted = None, None, False


class RepairTimePredictor:
    """Predict repair-time uncertainty with a controlled, reported fallback chain."""

    def __init__(
        self,
        registry: ModelRegistry,
        config: PredictionConfig,
        calibrator_loader: CalibratorLoader | None = None,
    ) -> None:
        self.registry = registry
        self.config = config
        self._calibrator_loader = calibrator_loader
        self._calibrator: DistributionCalibrator | None = None
        self._calibrator_error: str | None = None
        self._calibrator_attempted = False
        self._calibrator_lock = threading.Lock()

    # ------------------------------------------------------------------ public

    def predict(
        self,
        features: FeatureVector,
        hours_until_booking: float,
        elapsed_repair_hours: float = 0.0,
        *,
        model_name: str | None = None,
    ) -> RepairTimePrediction:
        if model_name is not None and model_name not in KNOWN_REPAIR_TIME_MODELS:
            raise ValueError(f"unknown model {model_name!r}; known: {KNOWN_REPAIR_TIME_MODELS}")
        requested = model_name or self.config.primary_model
        chain = [requested, *(m for m in self.config.fallback_chain if m != requested)]

        failures: list[str] = []
        for name in chain:
            try:
                distribution = self.registry.get(name).predict_distribution(features)
            except ModelUnavailableError as exc:
                failures.append(f"{name}: {exc.reason}")
                continue
            except Exception as exc:  # a model must never crash the engine (spec §21)
                failures.append(f"{name}: prediction failed ({type(exc).__name__})")
                logger.warning("model %s failed at prediction time", name, exc_info=True)
                continue

            distribution, calibrated, warnings = self._maybe_calibrate(name, distribution, features)
            prediction = self._summarise(
                distribution,
                requested=requested,
                used=name,
                fallback_reason="; ".join(failures) or None,
                calibrated=calibrated,
                hours_until_booking=hours_until_booking,
                elapsed_repair_hours=elapsed_repair_hours,
                warnings=warnings,
            )
            log_event(
                logger,
                "repair_time_predicted",
                model_requested=requested,
                model_used=name,
                fallback_used=prediction.fallback_used,
                calibrated=calibrated,
                median_hours=prediction.median_hours,
                upper_bound_hours=prediction.upper_bound_hours,
                probability_ready=prediction.probability_ready,
            )
            return prediction

        log_event(logger, "no_model_available", logging.ERROR, failures=failures)
        raise ModelUnavailableError("fallback_chain", "; ".join(failures))

    def model_statuses(self) -> list[ModelStatus]:
        return self.registry.status(self.config.fallback_chain)

    def calibrator_status(self) -> tuple[bool, str | None]:
        """``(available, reason)`` for the configured calibrator."""
        if self._calibrator_loader is None:
            return False, "no calibrator configured"
        if not self.config.use_calibration:
            return False, "disabled in config ([prediction].use_calibration = false)"
        calibrator = self._get_calibrator()
        return calibrator is not None, None if calibrator is not None else self._calibrator_error

    # ------------------------------------------------------------------ internals

    def _get_calibrator(self) -> DistributionCalibrator | None:
        if self._calibrator_loader is None or not self.config.use_calibration:
            return None
        with self._calibrator_lock:
            if not self._calibrator_attempted:
                self._calibrator_attempted = True
                try:
                    self._calibrator = self._calibrator_loader()
                except ModelUnavailableError as exc:
                    self._calibrator_error = exc.reason
                except Exception as exc:
                    self._calibrator_error = f"{type(exc).__name__}: {exc}"
                    logger.info("calibrator unavailable: %s", self._calibrator_error)
        return self._calibrator

    def _maybe_calibrate(
        self, model_name: str, distribution: RepairTimeDistribution, features: FeatureVector
    ) -> tuple[RepairTimeDistribution, bool, list[str]]:
        calibrator = self._get_calibrator()
        if calibrator is None or not calibrator.supports(model_name):
            return distribution, False, []
        try:
            return calibrator.calibrate(distribution, features), True, []
        except Exception as exc:
            logger.warning("calibration failed for %s", model_name, exc_info=True)
            return distribution, False, [f"Calibration skipped ({type(exc).__name__})."]

    def _summarise(
        self,
        distribution: RepairTimeDistribution,
        *,
        requested: str,
        used: str,
        fallback_reason: str | None,
        calibrated: bool,
        hours_until_booking: float,
        elapsed_repair_hours: float,
        warnings: list[str],
    ) -> RepairTimePrediction:
        cfg = self.config
        quantiles = distribution.quantiles(cfg.quantile_levels)
        readiness = readiness_probability(
            distribution,
            hours_until_booking,
            elapsed_repair_hours,
            condition_on_elapsed=cfg.condition_on_elapsed,
        )
        if readiness.degenerate:
            warnings = [
                *warnings,
                "The ticket has been open longer than the model's predicted repair-time range; "
                "readiness probability set to 0 (conservative).",
            ]
        return RepairTimePrediction(
            model_requested=requested,
            model_used=used,
            fallback_used=used != requested,
            fallback_reason=fallback_reason,
            calibrated=calibrated,
            quantiles=quantiles,
            median_hours=quantiles[quantile_key(0.5)],
            lower_bound_hours=quantiles[quantile_key(cfg.interval_lower)],
            upper_bound_hours=quantiles[quantile_key(cfg.interval_upper)],
            interval_level=cfg.interval_level,
            probability_ready=readiness.probability,
            hours_until_booking=hours_until_booking,
            elapsed_repair_hours=elapsed_repair_hours,
            conditioned_on_elapsed=readiness.conditioned_on_elapsed,
            warnings=warnings,
        )
