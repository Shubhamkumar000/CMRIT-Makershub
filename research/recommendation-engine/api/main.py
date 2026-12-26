"""FastAPI application.

    uvicorn api.main:app --reload

Endpoints: ``GET /health``, ``GET /models``, ``POST /recommendations``,
``POST /recommendations/reevaluate``, ``POST /recommendations/feedback``.
Interactive documentation: ``/docs`` (OpenAPI schema at ``/openapi.json``).

Authentication is NOT implemented in the standalone version (see docs/integration.md).
"""

from __future__ import annotations

import re
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from api.errors import register_error_handlers
from api.routes import recommendations, system
from recommendation_engine import __version__
from recommendation_engine.config import EngineConfig, get_config
from recommendation_engine.service.recommendation_service import RecommendationService
from recommendation_engine.utils.logging import configure_logging

_VALID_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def create_app(
    service: RecommendationService | None = None, config: EngineConfig | None = None
) -> FastAPI:
    config = service.config if service is not None else (config or get_config())
    configure_logging(config.logging.level)
    app = FastAPI(
        title="Recommendation Engine",
        version=__version__,
        description=(
            "Decision support for faulted, booked facilities: repair-time uncertainty -> "
            "readiness probability -> feasible rooms -> expected-cost ranking. Recommends only; "
            "a human administrator decides. Cost weights are uncalibrated prototype assumptions."
        ),
    )
    app.state.service = service or RecommendationService(config)

    @app.middleware("http")
    async def request_id_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        incoming = request.headers.get("X-Request-ID", "")
        request_id = incoming if _VALID_REQUEST_ID.match(incoming) else uuid.uuid4().hex[:12]
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    register_error_handlers(app)
    app.include_router(system.router)
    app.include_router(recommendations.router)
    return app


app = create_app()
