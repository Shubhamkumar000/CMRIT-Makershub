"""Recommendation service: the single entry point for the API, the CLI and future simulations.

Pipeline: validate -> features -> repair-time prediction -> candidate rooms -> expected-cost
decision -> explanation -> response. The service holds no state between calls.
"""

from __future__ import annotations

import hashlib
import json
import threading
import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from recommendation_engine import __version__
from recommendation_engine.config import EngineConfig, get_config
from recommendation_engine.decision.base import Decision, DecisionContext, DecisionEngine
from recommendation_engine.decision.decision_engine import ExpectedCostDecisionEngine
from recommendation_engine.decision.reevaluation import summarize_changes
from recommendation_engine.explanation.explanation_generator import (
    ExplanationInput,
    generate_explanation,
)
from recommendation_engine.features.feature_builder import build_features
from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.prediction.category_classifier import CategoryClassifier
from recommendation_engine.prediction.conformal import MapieConformalCalibrator
from recommendation_engine.prediction.factory import build_predictor
from recommendation_engine.prediction.predictor import RepairTimePredictor
from recommendation_engine.rooms.candidate_finder import (
    CandidateFinder,
    HardConstraintCandidateFinder,
)
from recommendation_engine.schemas.common import CategorySource
from recommendation_engine.schemas.features import UNKNOWN_CATEGORY
from recommendation_engine.schemas.feedback import FeedbackAck, RecommendationFeedback
from recommendation_engine.schemas.prediction import ModelStatus, RepairTimePrediction
from recommendation_engine.schemas.recommendation import (
    PreviousRecommendation,
    RecommendationRequest,
    RecommendationResponse,
    ReevaluationResponse,
    ScoredAction,
    TicketCategoryInfo,
)
from recommendation_engine.schemas.system import HealthResponse, ModelsResponse
from recommendation_engine.service.feedback_store import JsonlFeedbackStore
from recommendation_engine.utils.logging import get_logger, log_event, request_context
from recommendation_engine.utils.validation import (
    hours_between,
    resolve_evaluation_time,
    resolve_importance,
    validate_timing,
)

logger = get_logger(__name__)

Clock = Callable[[], datetime]
ClassifierLoader = Callable[[], CategoryClassifier]


class RecommendationService:
    def __init__(
        self,
        config: EngineConfig | None = None,
        *,
        predictor: RepairTimePredictor | None = None,
        candidate_finder: CandidateFinder | None = None,
        decision_engine: DecisionEngine | None = None,
        classifier_loader: ClassifierLoader | None = None,
        clock: Clock | None = None,
    ) -> None:
        self.config = config or get_config()
        self.predictor = predictor or build_predictor(self.config)
        self.candidate_finder = candidate_finder or HardConstraintCandidateFinder()
        self.decision_engine = decision_engine or ExpectedCostDecisionEngine(self.config)
        models_dir = self.config.models_dir
        self._classifier_loader = classifier_loader or (lambda: CategoryClassifier.load(models_dir))
        self._classifier: CategoryClassifier | None = None
        self._classifier_error: str | None = None
        self._classifier_attempted = False
        self._classifier_lock = threading.Lock()
        self.feedback_store = JsonlFeedbackStore(
            self.config.feedback_log, enabled=self.config.feedback.enabled
        )
        self._clock = clock

    # ------------------------------------------------------------------ public

    def recommend(
        self,
        request: RecommendationRequest,
        *,
        evaluation_time: datetime | None = None,
        request_id: str | None = None,
    ) -> RecommendationResponse:
        """Evaluate ``request`` at ``evaluation_time`` (default: request / clock time)."""
        with request_context(request_id or uuid.uuid4().hex[:12]):
            return self._recommend(request, evaluation_time)

    def reevaluate(
        self,
        request: RecommendationRequest,
        current_time: datetime,
        previous: PreviousRecommendation | None = None,
        *,
        request_id: str | None = None,
    ) -> ReevaluationResponse:
        """Re-run the full pipeline on the CURRENT state at ``current_time``.

        If the previous recommendation is supplied, the response also explains what changed.
        Nothing is scheduled or executed; the caller decides when to call this.
        """
        with request_context(request_id or uuid.uuid4().hex[:12]):
            current = self._recommend(request, current_time)
            summary = summarize_changes(previous, current) if previous is not None else None
            log_event(
                logger,
                "recommendation_reevaluated",
                previous_id=previous.recommendation_id if previous else "-",
                recommendation_id=current.recommendation_id,
                action_changed=summary.action_changed if summary else "-",
            )
        return ReevaluationResponse(
            recommendation=current,
            previous_recommendation_id=previous.recommendation_id if previous else None,
            change_summary=summary,
        )

    def health(self) -> HealthResponse:
        """Healthy when at least one model in the fallback chain can serve predictions."""
        cfg = self.config.prediction
        active = None
        for name in cfg.fallback_chain:
            try:
                self.predictor.registry.get(name)
            except ModelUnavailableError:
                continue
            active = name
            break
        calibration_ok, _ = self.predictor.calibrator_status()
        return HealthResponse(
            status="healthy" if active else "unhealthy",
            engine_version=__version__,
            config_version=self.config.meta.config_version,
            config_fingerprint=self.config.fingerprint(),
            primary_model=cfg.primary_model,
            primary_model_available=active == cfg.primary_model,
            active_model=active,
            fallback_active=active is not None and active != cfg.primary_model,
            calibration_available=calibration_ok and active == cfg.primary_model,
        )

    def models_overview(self) -> ModelsResponse:
        cfg = self.config.prediction
        return ModelsResponse(
            primary_model=cfg.primary_model,
            fallback_chain=list(cfg.fallback_chain),
            calibration_enabled=cfg.use_calibration,
            models=self.model_statuses(),
        )

    def record_feedback(self, feedback: RecommendationFeedback) -> FeedbackAck:
        """Store administrator feedback (JSON Lines). Does not change any recommendation."""
        ack = self.feedback_store.record(feedback)
        log_event(
            logger,
            "feedback_received",
            recommendation_id=feedback.recommendation_id,
            admin_action=feedback.admin_action.value,
            selected_action=feedback.selected_action.value,
            stored=ack.stored,
        )
        return ack

    def model_statuses(self) -> list[ModelStatus]:
        """Repair-time models, the calibration layer (M4) and the auxiliary classifier (M7)."""
        statuses = self.predictor.model_statuses()
        cal_ok, cal_reason = self.predictor.calibrator_status()
        statuses.append(
            ModelStatus(
                name=MapieConformalCalibrator.name,
                role="calibration",
                available=cal_ok,
                in_fallback_chain=False,
                reason=cal_reason,
                description="M4: conformal (CQR) calibration of lightgbm_quantile intervals.",
            )
        )
        classifier = self._get_classifier()
        statuses.append(
            ModelStatus(
                name=CategoryClassifier.name,
                role="auxiliary",
                available=classifier is not None,
                in_fallback_chain=False,
                reason=None if classifier is not None else self._classifier_error,
                description=CategoryClassifier.description,
            )
        )
        return statuses

    def _get_classifier(self) -> CategoryClassifier | None:
        if not self.config.classifier.enabled:
            self._classifier_error = "disabled in config ([classifier].enabled = false)"
            return None
        with self._classifier_lock:
            if not self._classifier_attempted:
                self._classifier_attempted = True
                try:
                    self._classifier = self._classifier_loader()
                except ModelUnavailableError as exc:
                    self._classifier_error = exc.reason
                except Exception as exc:
                    self._classifier_error = f"failed to load ({type(exc).__name__})"
                    logger.warning("category classifier failed to load", exc_info=True)
        return self._classifier

    # ------------------------------------------------------------------ pipeline

    def _recommend(
        self, request: RecommendationRequest, override: datetime | None
    ) -> RecommendationResponse:
        cfg = self.config
        ticket, booking = request.ticket, request.booking
        now = self._clock() if self._clock else None
        evaluation_time = resolve_evaluation_time(request, override, now=now)
        log_event(
            logger,
            "recommendation_requested",
            ticket_id=ticket.ticket_id,
            booking_id=booking.booking_id,
            affected_room=ticket.room_id,
            evaluation_time=evaluation_time.isoformat(),
            facilities=len(request.facilities),
        )

        warnings = validate_timing(
            request, evaluation_time, booking_horizon_hours=cfg.time.booking_horizon_hours
        )
        importance, importance_source = resolve_importance(booking, cfg.event_importance)
        category_info, category_warnings = self._category(request)
        warnings.extend(category_warnings)

        features = build_features(
            ticket,
            request.operational_context,
            category=None
            if category_info.category_used == UNKNOWN_CATEGORY
            else category_info.category_used,
            zone=cfg.time.zone,
        )
        hours_until = hours_between(evaluation_time, booking.start_time)
        elapsed = max(0.0, hours_between(ticket.created_at, evaluation_time))
        prediction = self.predictor.predict(features, hours_until, elapsed)

        candidates = self.candidate_finder.find(booking, request.facilities, ticket.room_id)
        log_event(
            logger,
            "candidate_rooms",
            feasible=candidates.feasible_ids,
            rejected=[r.room_id for r in candidates.rejected],
        )
        context = DecisionContext(
            ticket=ticket,
            booking=booking,
            importance=importance,
            prediction=prediction,
            candidates=candidates,
            evaluation_time=evaluation_time,
            fault_category=None
            if category_info.category_used == UNKNOWN_CATEGORY
            else category_info.category_used,
        )
        decision = self.decision_engine.decide(context)
        explanation = generate_explanation(
            ExplanationInput(
                prediction=prediction,
                decision=decision,
                candidates=candidates,
                booking_start=booking.start_time,
                evaluation_time=evaluation_time,
            )
        )

        response = self._build_response(
            request=request,
            evaluation_time=evaluation_time,
            prediction=prediction,
            decision=decision,
            candidates_summary=candidates.summary(),
            category_info=category_info,
            importance=importance,
            importance_source=importance_source,
            explanation=explanation,
            warnings=[*warnings, *prediction.warnings, *decision.warnings],
        )
        log_event(
            logger,
            "recommendation_generated",
            recommendation_id=response.recommendation_id,
            status=response.status.value,
            action=response.recommended_action.action.value,
            room=response.recommended_action.room_id or "-",
            expected_cost=response.recommended_action.expected_cost,
        )
        return response

    def _category(self, request: RecommendationRequest) -> tuple[TicketCategoryInfo, list[str]]:
        """Provided category, else the classifier's (if confident enough), else UNKNOWN.

        The classifier (M7) never decides the action; it only fills a missing category.
        """
        ticket = request.ticket
        if ticket.category is not None:
            info = TicketCategoryInfo(
                category_used=ticket.category, category_source=CategorySource.PROVIDED
            )
            return info, []

        unknown_note = (
            "repair-time statistics across all categories were used and degraded operation is "
            "not considered."
        )
        if not ticket.description.strip():
            info = TicketCategoryInfo(
                category_used=UNKNOWN_CATEGORY, category_source=CategorySource.UNKNOWN
            )
            return info, [f"Ticket category and description are missing; {unknown_note}"]

        classifier = self._get_classifier()
        if classifier is None:
            info = TicketCategoryInfo(
                category_used=UNKNOWN_CATEGORY, category_source=CategorySource.UNKNOWN
            )
            reason = self._classifier_error or "unavailable"
            return info, [
                f"Ticket category is missing and the category classifier is unavailable "
                f"({reason}); {unknown_note}"
            ]

        guess = classifier.predict(ticket.description)
        confidence = round(guess.confidence, 4)
        log_event(
            logger,
            "category_classified",
            predicted=guess.predicted_category,
            confidence=guess.confidence,
        )
        if guess.confidence >= self.config.classifier.min_confidence:
            info = TicketCategoryInfo(
                category_used=guess.predicted_category,
                category_source=CategorySource.CLASSIFIER,
                classifier_confidence=confidence,
            )
            return info, [
                f"Ticket category was missing; inferred {guess.predicted_category} from the "
                f"description (classifier confidence {guess.confidence:.0%})."
            ]
        info = TicketCategoryInfo(
            category_used=UNKNOWN_CATEGORY,
            category_source=CategorySource.UNKNOWN,
            classifier_confidence=confidence,
        )
        return info, [
            f"Ticket category is missing; the classifier's best guess "
            f"({guess.predicted_category}, {guess.confidence:.0%}) is below the "
            f"{self.config.classifier.min_confidence:.0%} confidence threshold, so {unknown_note}"
        ]

    # ------------------------------------------------------------------ response

    def _round(self, value: float) -> float:
        return round(value, self.config.decision.cost_decimals)

    def _rounded_action(self, action: ScoredAction) -> ScoredAction:
        return action.model_copy(
            update={
                "expected_cost": self._round(action.expected_cost),
                "cost_breakdown": {k: self._round(v) for k, v in action.cost_breakdown.items()},
            }
        )

    def _rounded_prediction(self, prediction: RepairTimePrediction) -> RepairTimePrediction:
        r = self._round
        return prediction.model_copy(
            update={
                "quantiles": {k: r(v) for k, v in prediction.quantiles.items()},
                "median_hours": r(prediction.median_hours),
                "lower_bound_hours": r(prediction.lower_bound_hours),
                "upper_bound_hours": r(prediction.upper_bound_hours),
                "probability_ready": r(prediction.probability_ready),
                "hours_until_booking": r(prediction.hours_until_booking),
                "elapsed_repair_hours": r(prediction.elapsed_repair_hours),
            }
        )

    def _recommendation_id(
        self, request: RecommendationRequest, evaluation_time: datetime, model_used: str
    ) -> str:
        """Content hash: identical inputs + config + model give the identical id."""
        payload = json.dumps(
            {
                "request": request.model_dump(mode="json"),
                "evaluation_time": evaluation_time.isoformat(),
                "config": self.config.fingerprint(),
                "engine_version": __version__,
                "model_used": model_used,
            },
            sort_keys=True,
        )
        return "REC-" + hashlib.sha256(payload.encode()).hexdigest()[:12]

    def _next_reevaluation(self, evaluation_time: datetime, booking_start: datetime) -> datetime:
        suggested = evaluation_time + timedelta(
            minutes=self.config.reevaluation.recommended_interval_minutes
        )
        if evaluation_time < booking_start < suggested:
            return booking_start
        return suggested

    def _build_response(
        self,
        *,
        request: RecommendationRequest,
        evaluation_time: datetime,
        prediction: RepairTimePrediction,
        decision: Decision,
        candidates_summary,
        category_info: TicketCategoryInfo,
        importance: int,
        importance_source,
        explanation: str,
        warnings: list[str],
    ) -> RecommendationResponse:
        alternatives = [self._rounded_action(a) for a in decision.ranked]
        generated_at = datetime.now(UTC) if request.timezone_aware else datetime.now()
        be = decision.break_even_probability
        return RecommendationResponse(
            recommendation_id=self._recommendation_id(
                request, evaluation_time, prediction.model_used
            ),
            status=decision.status,
            engine_version=__version__,
            config_version=self.config.meta.config_version,
            config_fingerprint=self.config.fingerprint(),
            evaluated_at=evaluation_time,
            generated_at=generated_at.replace(microsecond=0),
            ticket_id=request.ticket.ticket_id,
            booking_id=request.booking.booking_id,
            affected_room_id=request.affected_room_id,
            recommended_action=alternatives[0],
            alternatives=alternatives,
            infeasible_actions=list(decision.infeasible),
            repair_prediction=self._rounded_prediction(prediction),
            break_even_probability=None if be is None else self._round(be),
            candidate_rooms=candidates_summary,
            ticket_category=category_info,
            booking_importance=importance,
            importance_source=importance_source,
            explanation=explanation,
            warnings=warnings,
            next_reevaluation_at=self._next_reevaluation(
                evaluation_time, request.booking.start_time
            ),
        )
