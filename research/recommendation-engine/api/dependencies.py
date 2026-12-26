"""Request-scoped helpers shared by the routes."""

from __future__ import annotations

from fastapi import Request

from recommendation_engine.service.recommendation_service import RecommendationService


def get_service(request: Request) -> RecommendationService:
    return request.app.state.service


def get_request_id(request: Request) -> str:
    return request.state.request_id
