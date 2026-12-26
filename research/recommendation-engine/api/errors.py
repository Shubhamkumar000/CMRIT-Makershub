"""Uniform error envelope: ``{"status": "ERROR", "error": {"code", "message", "details"}}``.

=============================  ======  =====================================================
Situation                      HTTP    error.code
=============================  ======  =====================================================
Malformed JSON / schema error  400     specific code when known (INVALID_BOOKING_TIME,
                                       ROOM_MISMATCH, MIXED_TIMEZONES, DUPLICATE_ROOM),
                                       otherwise VALIDATION_ERROR
Business-rule violation        400     e.g. BOOKING_ALREADY_ENDED, UNKNOWN_EVENT_TYPE
No repair-time model usable    503     MODEL_UNAVAILABLE
Unexpected failure             500     INTERNAL_ERROR (no stack trace in the response)
=============================  ======  =====================================================

Validation details carry the field location, type and message, but never the submitted values.
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from recommendation_engine.prediction.base import ModelUnavailableError
from recommendation_engine.schemas.common import ErrorCode
from recommendation_engine.schemas.recommendation import ErrorBody, ErrorResponse
from recommendation_engine.utils.logging import get_logger, log_event
from recommendation_engine.utils.validation import EngineValidationError

logger = get_logger(__name__)

_CODES_BY_TYPE = {code.value.lower(): code for code in ErrorCode}


def error_response(
    status_code: int,
    code: ErrorCode,
    message: str,
    details: list[dict[str, Any]] | None = None,
    request_id: str | None = None,
) -> JSONResponse:
    body = ErrorResponse(error=ErrorBody(code=code, message=message, details=details or []))
    headers = {"X-Request-ID": request_id} if request_id else None
    return JSONResponse(
        status_code=status_code, content=body.model_dump(mode="json"), headers=headers
    )


def _request_id(request: Request) -> str | None:
    return getattr(request.state, "request_id", None)


def _location(loc: tuple[Any, ...] | list[Any]) -> list[Any]:
    parts = list(loc)
    return parts[1:] if parts and parts[0] == "body" else parts


async def validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    code = next(
        (_CODES_BY_TYPE[e["type"]] for e in errors if e.get("type") in _CODES_BY_TYPE),
        ErrorCode.VALIDATION_ERROR,
    )
    details = [
        {"loc": _location(e.get("loc", ())), "type": e.get("type"), "msg": e.get("msg")}
        for e in errors
    ]
    first = details[0] if details else {"loc": [], "msg": "invalid request"}
    where = ".".join(str(p) for p in first["loc"]) or "body"
    message = f"{where}: {first['msg']}"
    log_event(logger, "request_rejected", code=code.value, errors=len(details))
    return error_response(400, code, message, details, _request_id(request))


async def engine_validation_handler(request: Request, exc: EngineValidationError) -> JSONResponse:
    log_event(logger, "request_rejected", code=exc.code.value)
    details = [exc.details] if exc.details else []
    return error_response(400, exc.code, exc.message, details, _request_id(request))


async def model_unavailable_handler(request: Request, exc: ModelUnavailableError) -> JSONResponse:
    log_event(logger, "model_unavailable", reason=exc.reason)
    return error_response(
        503,
        ErrorCode.MODEL_UNAVAILABLE,
        "No repair-time model is available (not even the baseline).",
        [{"reason": exc.reason}],
        _request_id(request),
    )


async def internal_error_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("unhandled error")
    return error_response(
        500,
        ErrorCode.INTERNAL_ERROR,
        "Internal error; see server logs.",
        None,
        _request_id(request),
    )


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(RequestValidationError, validation_handler)  # type: ignore[arg-type]
    app.add_exception_handler(EngineValidationError, engine_validation_handler)  # type: ignore[arg-type]
    app.add_exception_handler(ModelUnavailableError, model_unavailable_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, internal_error_handler)
