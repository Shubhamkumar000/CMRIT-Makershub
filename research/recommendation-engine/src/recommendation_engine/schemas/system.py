"""Schemas for the operational endpoints (``GET /health``, ``GET /models``)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from recommendation_engine.schemas.common import OutputModel
from recommendation_engine.schemas.prediction import ModelStatus


class HealthResponse(OutputModel):
    status: Literal["healthy", "unhealthy"] = Field(
        description="healthy = at least one model in the fallback chain can serve predictions."
    )
    engine_version: str
    config_version: str
    config_fingerprint: str
    primary_model: str
    primary_model_available: bool
    active_model: str | None = Field(description="Model that would serve the next request.")
    fallback_active: bool
    calibration_available: bool


class ModelsResponse(OutputModel):
    primary_model: str
    fallback_chain: list[str]
    calibration_enabled: bool
    models: list[ModelStatus]
