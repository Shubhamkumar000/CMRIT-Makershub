"""HTTP API: endpoints, response contract, error envelope and status codes."""

from __future__ import annotations

import copy
import json
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from api.main import create_app
from conftest import EXPECTED_ACTIVE_MODEL, LIGHTGBM_AVAILABLE
from recommendation_engine.schemas import (
    RecommendationResponse,
    ReevaluationResponse,
)
from recommendation_engine.service.recommendation_service import RecommendationService


@pytest.fixture(scope="module")
def client(trained_service) -> TestClient:
    return TestClient(create_app(service=trained_service))


@pytest.fixture(scope="module")
def baseline_client(service) -> TestClient:
    return TestClient(create_app(service=service))


@pytest.fixture
def body(example_request_dict):
    return copy.deepcopy(example_request_dict)


def assert_error(response, status: int, code: str):
    assert response.status_code == status, response.text
    payload = response.json()
    assert payload["status"] == "ERROR"
    assert payload["error"]["code"] == code
    assert payload["error"]["message"]
    return payload["error"]


# ----------------------------------------------------------------------------- system


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    h = r.json()
    assert h["status"] == "healthy"
    assert h["active_model"] == EXPECTED_ACTIVE_MODEL
    assert h["primary_model_available"] is LIGHTGBM_AVAILABLE
    assert h["fallback_active"] is not LIGHTGBM_AVAILABLE
    assert h["calibration_available"] is LIGHTGBM_AVAILABLE


def test_health_reports_fallback_without_artifacts(baseline_client):
    h = baseline_client.get("/health").json()
    assert h["status"] == "healthy"  # the baseline can still serve predictions
    assert h["active_model"] == "per_category_baseline" and h["fallback_active"] is True


def test_models(client):
    r = client.get("/models")
    assert r.status_code == 200
    data = r.json()
    assert data["primary_model"] == "lightgbm_quantile"
    assert data["fallback_chain"] == ["lightgbm_quantile", "ngboost", "per_category_baseline"]
    names = {m["name"]: m for m in data["models"]}
    assert names["random_survival_forest"]["role"] == "experimental"
    assert names["category_classifier"]["role"] == "auxiliary"


def test_openapi_documents_endpoints(client):
    paths = client.get("/openapi.json").json()["paths"]
    for path in (
        "/health",
        "/models",
        "/recommendations",
        "/recommendations/reevaluate",
        "/recommendations/feedback",
    ):
        assert path in paths


# ----------------------------------------------------------------------------- recommendations


def test_post_recommendation_contract(client, body):
    r = client.post("/recommendations", json=body, headers={"X-Request-ID": "trace-123"})
    assert r.status_code == 200, r.text
    assert r.headers["X-Request-ID"] == "trace-123"
    data = r.json()
    RecommendationResponse.model_validate(data)  # exact contract
    pred = data["repair_prediction"]
    assert pred["model_used"] == EXPECTED_ACTIVE_MODEL
    assert (
        pred["calibrated"] is LIGHTGBM_AVAILABLE and pred["fallback_used"] is not LIGHTGBM_AVAILABLE
    )
    assert 0 <= pred["probability_ready"] <= 1
    assert data["candidate_rooms"]["feasible"] == ["ROOM_B", "ROOM_C"]
    ranks = [a["rank"] for a in data["alternatives"]]
    costs = [a["expected_cost"] for a in data["alternatives"]]
    assert ranks == list(range(1, len(ranks) + 1)) and costs == sorted(costs)
    assert data["recommended_action"] == data["alternatives"][0]
    assert all(a["cost_breakdown"] for a in data["alternatives"])
    assert data["explanation"] and data["requires_human_approval"] is True
    assert data["status"] == "SUCCESS"


def test_invalid_request_id_header_is_replaced(client, body):
    r = client.post("/recommendations", json=body, headers={"X-Request-ID": "bad id\n!"})
    assert r.headers["X-Request-ID"] != "bad id\n!" and len(r.headers["X-Request-ID"]) == 12


def test_no_feasible_room_returns_structured_success(client, body):
    body["facilities"] = []
    r = client.post("/recommendations", json=body)
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "NO_ALTERNATIVE_ROOM"
    assert data["recommended_action"]["action"] in {"REPAIR", "RESCHEDULE"}
    assert {a["action"] for a in data["alternatives"]} == {"REPAIR", "RESCHEDULE"}
    assert any(a["action"] == "RELOCATE" for a in data["infeasible_actions"])


def test_booking_in_progress_is_handled(client, body):
    body["operational_context"]["evaluation_time"] = "2026-09-24T14:30:00"
    data = client.post("/recommendations", json=body).json()
    assert data["repair_prediction"]["probability_ready"] == 0.0
    assert any("already started" in w for w in data["warnings"])


def test_identical_requests_identical_responses(client, body):
    a = client.post("/recommendations", json=body).json()
    b = client.post("/recommendations", json=body).json()
    a.pop("generated_at")
    b.pop("generated_at")
    assert a == b


# ----------------------------------------------------------------------------- errors


def test_missing_ticket_is_400(client, body):
    del body["ticket"]
    err = assert_error(client.post("/recommendations", json=body), 400, "VALIDATION_ERROR")
    assert err["details"][0]["loc"] == ["ticket"]
    assert "input" not in err["details"][0]  # submitted values are never echoed


def test_invalid_booking_time_is_400(client, body):
    body["booking"]["end_time"] = "2026-09-24T13:00:00"
    assert_error(client.post("/recommendations", json=body), 400, "INVALID_BOOKING_TIME")


def test_room_mismatch_is_400(client, body):
    body["booking"]["room_id"] = "ROOM_B"
    assert_error(client.post("/recommendations", json=body), 400, "ROOM_MISMATCH")


def test_mixed_timezones_is_400(client, body):
    body["ticket"]["created_at"] = "2026-09-24T09:00:00Z"
    assert_error(client.post("/recommendations", json=body), 400, "MIXED_TIMEZONES")


def test_booking_already_ended_is_400(client, body):
    body["operational_context"]["evaluation_time"] = "2026-09-24T17:00:00"
    assert_error(client.post("/recommendations", json=body), 400, "BOOKING_ALREADY_ENDED")


def test_unknown_event_type_is_400(client, body):
    body["booking"].update(event_type="BOARD_RETREAT", importance=None)
    err = assert_error(client.post("/recommendations", json=body), 400, "UNKNOWN_EVENT_TYPE")
    assert "INVESTOR_PITCH" in err["details"][0]["known_event_types"]


def test_malformed_json_is_400(client):
    r = client.post(
        "/recommendations", content=b"{not json", headers={"Content-Type": "application/json"}
    )
    assert_error(r, 400, "VALIDATION_ERROR")


def test_unknown_field_is_400(client, body):
    body["booking"]["required_equipments"] = ["PROJECTOR"]
    err = assert_error(client.post("/recommendations", json=body), 400, "VALIDATION_ERROR")
    assert err["details"][0]["type"] == "extra_forbidden"


def test_no_model_available_is_503(config, tmp_path, body):
    from conftest import derive_config

    cfg = derive_config(
        config,
        {
            "paths": {
                "models_dir": tmp_path / "none",
                "training_data_file": tmp_path / "absent.csv",
            }
        },
    )
    client = TestClient(create_app(service=RecommendationService(cfg)))
    assert client.get("/health").status_code == 503
    err = assert_error(client.post("/recommendations", json=body), 503, "MODEL_UNAVAILABLE")
    assert "per_category_baseline" in err["details"][0]["reason"]


def test_unexpected_error_is_500_without_internals(trained_service, body):
    class Exploding(RecommendationService):
        def recommend(self, *args, **kwargs):
            raise RuntimeError("secret internal detail")

    broken = Exploding(trained_service.config)
    client = TestClient(create_app(service=broken), raise_server_exceptions=False)
    r = client.post("/recommendations", json=body)
    err = assert_error(r, 500, "INTERNAL_ERROR")
    assert "secret" not in json.dumps(err)


# ----------------------------------------------------------------------------- re-evaluation


def test_reevaluate_endpoint(client, body):
    first = client.post("/recommendations", json=body).json()
    room_c = next(f for f in body["facilities"] if f["room_id"] == "ROOM_C")
    room_c["available"] = False
    r = client.post(
        "/recommendations/reevaluate",
        json={
            "request": body,
            "current_time": "2026-09-24T11:00:00",
            "previous_recommendation": first,
        },
    )
    assert r.status_code == 200, r.text
    data = ReevaluationResponse.model_validate(r.json())
    s = data.change_summary
    assert data.previous_recommendation_id == first["recommendation_id"]
    assert data.recommendation.evaluated_at == datetime(2026, 9, 24, 11)
    assert s.rooms_no_longer_feasible == ["ROOM_C"] and s.action_changed is True
    assert data.recommendation.recommended_action.room_id == "ROOM_B"


def test_reevaluate_requires_current_time(client, body):
    r = client.post("/recommendations/reevaluate", json={"request": body})
    err = assert_error(r, 400, "VALIDATION_ERROR")
    assert err["details"][0]["loc"] == ["current_time"]


# ----------------------------------------------------------------------------- feedback


def _feedback(**overrides):
    data = {
        "recommendation_id": "REC-001",
        "selected_action": "RELOCATE",
        "selected_room_id": "ROOM_C",
        "admin_action": "ACCEPT",
        "actual_outcome": "Pitch held in ROOM_C",
        "timestamp": "2026-09-24T10:05:00",
    }
    data.update(overrides)
    return data


def test_feedback_is_stored_as_jsonl(fast_config, trained_service):
    client = TestClient(create_app(service=trained_service))
    r = client.post("/recommendations/feedback", json=_feedback())
    assert r.status_code == 200
    assert r.json() == {"status": "RECORDED", "recommendation_id": "REC-001", "stored": True}
    lines = fast_config.feedback_log.read_text().strip().splitlines()
    record = json.loads(lines[-1])
    assert record["admin_action"] == "ACCEPT" and "received_at" in record


def test_feedback_can_be_disabled(fast_config, tmp_path):
    from conftest import derive_config

    cfg = derive_config(
        fast_config,
        {"feedback": {"enabled": False}, "paths": {"feedback_log": tmp_path / "fb.jsonl"}},
    )
    client = TestClient(create_app(service=RecommendationService(cfg)))
    assert client.post("/recommendations/feedback", json=_feedback()).json()["stored"] is False
    assert not (tmp_path / "fb.jsonl").exists()


def test_invalid_feedback_is_400(client):
    r = client.post("/recommendations/feedback", json=_feedback(admin_action="AUTO_EXECUTE"))
    assert_error(r, 400, "VALIDATION_ERROR")
