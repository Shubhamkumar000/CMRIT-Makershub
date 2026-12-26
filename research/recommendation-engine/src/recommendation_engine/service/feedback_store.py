"""Append-only JSON Lines store for administrator feedback (no database).

Each line is one validated :class:`RecommendationFeedback` plus ``received_at``. Intended for the
standalone prototype and later offline analysis (e.g. recalibrating costs or repair-time models);
the integrating application may keep its own records instead and disable this in config.
"""

from __future__ import annotations

import json
import threading
from datetime import UTC, datetime
from pathlib import Path

from recommendation_engine.schemas.feedback import FeedbackAck, RecommendationFeedback


class JsonlFeedbackStore:
    def __init__(self, path: Path, *, enabled: bool = True):
        self.path = path
        self.enabled = enabled
        self._lock = threading.Lock()

    def record(self, feedback: RecommendationFeedback) -> FeedbackAck:
        if not self.enabled:
            return FeedbackAck(recommendation_id=feedback.recommendation_id, stored=False)
        line = json.dumps(
            {
                "received_at": datetime.now(UTC).isoformat(timespec="seconds"),
                **feedback.model_dump(mode="json"),
            },
            sort_keys=True,
        )
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self.path.open("a", encoding="utf-8") as fh:
                fh.write(line + "\n")
        return FeedbackAck(recommendation_id=feedback.recommendation_id, stored=True)
