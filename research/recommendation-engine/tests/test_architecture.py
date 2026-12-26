"""Architecture guards: layer separation, no LLMs, no hard-coded machine paths.

These tests fail the build if a future change couples the decision layer to a specific model,
pulls an LLM into the engine, or hard-codes a developer's filesystem path.
"""

from __future__ import annotations

import ast
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "src" / "recommendation_engine"
PKG = "recommendation_engine"

# subpackage -> first-party prefixes it must NOT import
FORBIDDEN_IMPORTS: dict[str, tuple[str, ...]] = {
    "decision": (f"{PKG}.prediction",),
    "rooms": (f"{PKG}.prediction", f"{PKG}.decision"),
    "prediction": (
        f"{PKG}.decision",
        f"{PKG}.rooms",
        f"{PKG}.explanation",
        f"{PKG}.service",
    ),
    "explanation": (f"{PKG}.prediction",),
}

LLM_MODULES = {
    "openai",
    "anthropic",
    "langchain",
    "langchain_core",
    "langchain_community",
    "llama_index",
    "ollama",
    "cohere",
    "google.generativeai",
    "google.genai",
}


def _python_files(*dirs: Path) -> list[Path]:
    return sorted(p for d in dirs if d.exists() for p in d.rglob("*.py"))


def _imports(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(), filename=str(path))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                pytest.fail(f"{path}: use absolute imports (found relative import)")
            if node.module:
                names.add(node.module)
                names.update(f"{node.module}.{alias.name}" for alias in node.names)
    return names


@pytest.mark.parametrize("subpackage", sorted(FORBIDDEN_IMPORTS))
def test_layer_boundaries(subpackage):
    violations = []
    for path in _python_files(PACKAGE / subpackage):
        for name in _imports(path):
            if name.startswith(FORBIDDEN_IMPORTS[subpackage]):
                violations.append(f"{path.relative_to(ROOT)} imports {name}")
    assert not violations, "\n".join(violations)


def test_schemas_depend_only_on_schemas():
    violations = [
        f"{path.relative_to(ROOT)} imports {name}"
        for path in _python_files(PACKAGE / "schemas")
        for name in _imports(path)
        if name.startswith(f"{PKG}.") and not name.startswith(f"{PKG}.schemas")
    ]
    assert not violations, "\n".join(violations)


def test_no_llm_libraries_anywhere():
    violations = [
        f"{path.relative_to(ROOT)} imports {name}"
        for path in _python_files(PACKAGE, ROOT / "api", ROOT / "scripts")
        for name in _imports(path)
        if any(name == m or name.startswith(m + ".") for m in LLM_MODULES)
    ]
    assert not violations, "\n".join(violations)


def test_no_hard_coded_machine_paths():
    suspicious = ("/Users/", "/home/", "C:\\")
    offenders = [
        str(path.relative_to(ROOT))
        for path in [
            *_python_files(PACKAGE, ROOT / "api", ROOT / "scripts"),
            ROOT / "config" / "engine.toml",
        ]
        if any(s in path.read_text() for s in suspicious)
    ]
    assert not offenders, offenders
