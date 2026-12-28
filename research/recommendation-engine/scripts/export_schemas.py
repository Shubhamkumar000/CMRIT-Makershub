"""Export the exact JSON Schemas of the API contract and regenerate example payloads.

    python scripts/export_schemas.py

Writes:
    docs/schemas/*.schema.json      JSON Schema (draft 2020-12) generated from the Pydantic models
    examples/sample_response.json            POST /recommendations response for sample_request.json
    examples/sample_reevaluate_request.json  POST /recommendations/reevaluate body
    examples/sample_reevaluate_response.json its response
    examples/sample_feedback.json            POST /recommendations/feedback body
    examples/sample_error.json               a 400 error envelope

The schemas are the source of truth for integration; tests fail if the committed files drift from
the code. Example responses reflect whichever model artifacts are present in models/ (the
``repair_prediction.model_used`` field says which).
"""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

from pydantic import BaseModel

from recommendation_engine.config import load_config
from recommendation_engine.schemas import (
    ErrorResponse,
    FeedbackAck,
    HealthResponse,
    ModelsResponse,
    RecommendationFeedback,
    RecommendationRequest,
    RecommendationResponse,
    ReevaluationRequest,
    ReevaluationResponse,
)

SCHEMAS: dict[str, tuple[type[BaseModel], str]] = {
    "recommendation_request": (RecommendationRequest, "validation"),
    "recommendation_response": (RecommendationResponse, "serialization"),
    "reevaluation_request": (ReevaluationRequest, "validation"),
    "reevaluation_response": (ReevaluationResponse, "serialization"),
    "feedback_request": (RecommendationFeedback, "validation"),
    "feedback_response": (FeedbackAck, "serialization"),
    "error_response": (ErrorResponse, "serialization"),
    "health_response": (HealthResponse, "serialization"),
    "models_response": (ModelsResponse, "serialization"),
}


def schema_documents() -> dict[str, dict[str, Any]]:
    docs = {}
    for name, (model, mode) in SCHEMAS.items():
        schema = model.model_json_schema(mode=mode)  # type: ignore[arg-type]
        docs[name] = {
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "$id": f"recommendation-engine/{name}.schema.json",
            **schema,
        }
    return docs


def _write(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n")


def main() -> int:
    config = load_config()
    schema_dir = config.project_root / "docs" / "schemas"
    for name, doc in schema_documents().items():
        _write(schema_dir / f"{name}.schema.json", doc)
    print(f"schemas  -> {schema_dir} ({len(SCHEMAS)} files)")

    from recommendation_engine.service.recommendation_service import RecommendationService

    examples = config.examples_dir
    service = RecommendationService(config)
    request_body = json.loads((examples / "sample_request.json").read_text())
    response = service.recommend(RecommendationRequest.model_validate(request_body))
    response_json = response.model_dump(mode="json")
    _write(examples / "sample_response.json", response_json)

    changed = copy.deepcopy(request_body)
    room_c = next(f for f in changed["facilities"] if f["room_id"] == "ROOM_C")
    room_c["busy_intervals"].append({"start": "2026-09-24T14:00:00", "end": "2026-09-24T15:00:00"})
    reevaluate_body = {
        "request": changed,
        "current_time": "2026-09-24T12:00:00",
        "previous_recommendation": {
            "recommendation_id": response_json["recommendation_id"],
            "evaluated_at": response_json["evaluated_at"],
            "recommended_action": response_json["recommended_action"],
            "repair_prediction": {
                "probability_ready": response_json["repair_prediction"]["probability_ready"]
            },
            "candidate_rooms": {"feasible": response_json["candidate_rooms"]["feasible"]},
        },
    }
    _write(examples / "sample_reevaluate_request.json", reevaluate_body)
    parsed = ReevaluationRequest.model_validate(reevaluate_body)
    reevaluated = service.reevaluate(
        parsed.request, parsed.current_time, parsed.previous_recommendation
    )
    _write(examples / "sample_reevaluate_response.json", reevaluated.model_dump(mode="json"))

    _write(
        examples / "sample_feedback.json",
        {
            "recommendation_id": response_json["recommendation_id"],
            "selected_action": response_json["recommended_action"]["action"],
            "selected_room_id": response_json["recommended_action"]["room_id"],
            "admin_action": "ACCEPT",
            "actual_outcome": "Booking moved; event ran as planned.",
            "actual_repair_hours": 2.4,
            "timestamp": "2026-09-24T10:07:00",
        },
    )
    _write(
        examples / "sample_error.json",
        {
            "status": "ERROR",
            "error": {
                "code": "INVALID_BOOKING_TIME",
                "message": "booking: booking.end_time must be after booking.start_time.",
                "details": [
                    {
                        "loc": ["booking"],
                        "type": "invalid_booking_time",
                        "msg": "booking.end_time must be after booking.start_time.",
                    }
                ],
            },
        },
    )
    print(f"examples -> {examples} (model used: {response.repair_prediction.model_used})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
