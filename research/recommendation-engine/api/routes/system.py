"""Operational endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from api.dependencies import get_service
from recommendation_engine.schemas.system import HealthResponse, ModelsResponse
from recommendation_engine.service.recommendation_service import RecommendationService

ServiceDep = Annotated[RecommendationService, Depends(get_service)]

router = APIRouter(tags=["system"])


@router.get(
    "/health",
    response_model=HealthResponse,
    responses={503: {"model": HealthResponse, "description": "No model can serve predictions."}},
)
def health(service: ServiceDep) -> JSONResponse:
    report = service.health()
    return JSONResponse(
        status_code=200 if report.status == "healthy" else 503,
        content=report.model_dump(mode="json"),
    )


@router.get("/models", response_model=ModelsResponse)
def models(service: ServiceDep) -> ModelsResponse:
    """Every repair-time model, the calibration layer and the auxiliary classifier."""
    return service.models_overview()
