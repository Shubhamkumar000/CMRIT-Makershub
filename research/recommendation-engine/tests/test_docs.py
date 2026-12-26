"""Documentation and contract artifacts stay consistent with the code."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

from recommendation_engine.schemas import (
    ErrorResponse,
    RecommendationFeedback,
    RecommendationRequest,
    RecommendationResponse,
    ReevaluationRequest,
    ReevaluationResponse,
)

ROOT = Path(__file__).resolve().parents[1]


def _load_script(name: str):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_committed_json_schemas_match_code():
    export = _load_script("export_schemas")
    for name, document in export.schema_documents().items():
        path = ROOT / "docs" / "schemas" / f"{name}.schema.json"
        assert path.is_file(), f"missing {path}; run python scripts/export_schemas.py"
        assert json.loads(path.read_text()) == document, (
            f"{path.name} is out of date; run python scripts/export_schemas.py"
        )


@pytest.mark.parametrize(
    ("filename", "model"),
    [
        ("sample_request.json", RecommendationRequest),
        ("sample_response.json", RecommendationResponse),
        ("sample_reevaluate_request.json", ReevaluationRequest),
        ("sample_reevaluate_response.json", ReevaluationResponse),
        ("sample_feedback.json", RecommendationFeedback),
        ("sample_error.json", ErrorResponse),
    ],
)
def test_examples_match_the_contract(filename, model):
    model.model_validate_json((ROOT / "examples" / filename).read_text())


def test_integration_doc_states_required_facts():
    text = (ROOT / "docs" / "integration.md").read_text()
    for phrase in (
        "POST /recommendations",
        "POST /recommendations/reevaluate",
        "Authentication: Not implemented in standalone version.",
        "Database: Standalone engine does not depend on the application's database.",
        "Existing Application",
        "fallback_used",
        "MODEL_UNAVAILABLE",
        "NO_ALTERNATIVE_ROOM",
    ):
        assert phrase in text, phrase


def test_readme_states_required_caveats():
    text = (ROOT / "README.md").read_text()
    assert (
        "The current cost parameters are prototype assumptions and require calibration against "
        "real\n> operational data." in text
    )
    assert "Demonstration data are synthetic unless explicitly identified otherwise." in text
    for n, heading in enumerate(
        [
            "Project overview",
            "Research motivation",
            "Architecture",
            "Installation",
            "Repository structure",
            "Configuration",
            "Sample data",
            "Model training",
            "Running the API",
            "Running the demo",
            "API examples",
            "Testing",
            "Model descriptions",
            "Decision logic",
            "Limitations",
            "Integration instructions",
            "Research reproducibility notes",
        ],
        start=1,
    ):
        assert f"## {n}. {heading}" in text, heading


def test_research_mapping_covers_every_model():
    text = (ROOT / "docs" / "research_mapping.md").read_text()
    for model_id in ("M1", "M2", "M3", "M4", "M5", "M6", "M7"):
        assert f"| {model_id} |" in text
    for module in (
        "candidate_finder.py",
        "cost_model.py",
        "decision_engine.py",
        "reevaluation.py",
        "explanation_generator.py",
        "predictor.py",
    ):
        assert module in text


def test_sample_requests_run(service):
    """Every file in my_requests/ is a valid request, except the deliberate error sample."""
    from pydantic import ValidationError

    folder = ROOT / "my_requests"
    files = sorted(folder.glob("*.json"))
    assert len(files) >= 9
    for path in files:
        if "error" in path.name:
            with pytest.raises(ValidationError):
                RecommendationRequest.model_validate_json(path.read_text())
            continue
        response = service.recommend(RecommendationRequest.model_validate_json(path.read_text()))
        assert response.recommended_action == response.alternatives[0], path.name
