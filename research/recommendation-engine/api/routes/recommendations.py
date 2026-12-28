"""Recommendation endpoints. The engine recommends; it never executes any action."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends

from api.dependencies import get_request_id, get_service
from recommendation_engine.schemas.feedback import FeedbackAck, RecommendationFeedback
from recommendation_engine.schemas.recommendation import (
    ErrorResponse,
    RecommendationRequest,
    RecommendationResponse,
    ReevaluationRequest,
    ReevaluationResponse,
)
from recommendation_engine.service.recommendation_service import RecommendationService

ServiceDep = Annotated[RecommendationService, Depends(get_service)]
RequestIdDep = Annotated[str, Depends(get_request_id)]

router = APIRouter(prefix="/recommendations", tags=["recommendations"])

ERRORS: dict[int | str, dict[str, Any]] = {
    400: {"model": ErrorResponse, "description": "Invalid request"},
    500: {"model": ErrorResponse, "description": "Internal error"},
    503: {"model": ErrorResponse, "description": "No repair-time model available"},
}


@router.post("", response_model=RecommendationResponse, responses=ERRORS)
def create_recommendation(
    request: RecommendationRequest,
    service: ServiceDep,
    request_id: RequestIdDep,
) -> RecommendationResponse:
    """Predict repair-time uncertainty, find feasible rooms, rank actions by expected cost."""
    return service.recommend(request, request_id=request_id)


@router.post("/reevaluate", response_model=ReevaluationResponse, responses=ERRORS)
def reevaluate_recommendation(
    body: ReevaluationRequest,
    service: ServiceDep,
    request_id: RequestIdDep,
) -> ReevaluationResponse:
    """Re-run the pipeline on the current state at ``current_time`` and explain what changed."""
    return service.reevaluate(
        body.request, body.current_time, body.previous_recommendation, request_id=request_id
    )


@router.post("/feedback", response_model=FeedbackAck, responses=ERRORS)
def record_feedback(
    feedback: RecommendationFeedback,
    service: ServiceDep,
) -> FeedbackAck:
    """Record what the administrator did with a recommendation (optional; JSON Lines)."""
    return service.record_feedback(feedback)
