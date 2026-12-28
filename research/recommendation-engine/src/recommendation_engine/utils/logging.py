"""Structured, standard-library logging with a per-request correlation id.

Log lines are ``key=value`` pairs so they are grep-able without a log platform. Free-text
fields (ticket descriptions, admin outcome notes) are never logged.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any

_request_id: ContextVar[str] = ContextVar("request_id", default="-")

LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s [request_id=%(request_id)s] %(message)s"


class _RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = _request_id.get()
        return True


def configure_logging(level: str = "INFO") -> None:
    """Configure the ``recommendation_engine`` logger once (idempotent)."""
    logger = logging.getLogger("recommendation_engine")
    logger.setLevel(level.upper())
    if not any(getattr(h, "_recengine", False) for h in logger.handlers):
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter(LOG_FORMAT))
        handler.addFilter(_RequestIdFilter())
        handler._recengine = True  # type: ignore[attr-defined]
        logger.addHandler(handler)
    logger.propagate = False
    # Third-party libraries that log via the root logger (e.g. MAPIE's "predictions are
    # ill-sorted", which our quantile rearrangement already handles) would otherwise trigger
    # logging.basicConfig and print INFO noise. A root NullHandler prevents that.
    root = logging.getLogger()
    if not root.handlers:
        root.addHandler(logging.NullHandler())


def get_logger(name: str) -> logging.Logger:
    logger = logging.getLogger(name)
    if not any(isinstance(f, _RequestIdFilter) for f in logger.filters):
        logger.addFilter(_RequestIdFilter())
    return logger


@contextmanager
def request_context(request_id: str) -> Iterator[None]:
    """Bind ``request_id`` to every log line emitted inside the block."""
    token = _request_id.set(request_id)
    try:
        yield
    finally:
        _request_id.reset(token)


def current_request_id() -> str:
    return _request_id.get()


def _format_value(value: Any) -> str:
    if isinstance(value, float):
        return f"{value:.4f}"
    if isinstance(value, list | tuple):
        return "[" + ",".join(_format_value(v) for v in value) + "]"
    text = str(value)
    return f'"{text}"' if " " in text else text


def log_event(logger: logging.Logger, event: str, level: int = logging.INFO, **fields: Any) -> None:
    """Emit ``event=<name> k1=v1 k2=v2`` with keys in sorted order (deterministic)."""
    parts = [f"event={event}"] + [f"{k}={_format_value(fields[k])}" for k in sorted(fields)]
    logger.log(level, " ".join(parts))
