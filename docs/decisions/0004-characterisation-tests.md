# 0004: Prove the rewrite with characterisation tests

**Status:** accepted (Phase 1, December 2026)

## Context

Phase 1 rewrote the whole backend while promising no change in behaviour. The old backend had no tests.

## Decision

Before writing the new API, write an HTTP-level test suite (88 tests across every endpoint) and run it against the **old** JavaScript backend until it passes. That records how the system actually behaves. The new API then had to pass the same suite unchanged. Known bugs were kept and marked (`KNOWN BUG`/`KNOWN ISSUE`) instead of being fixed silently, so the comparison stayed meaningful. Intentional differences for malformed requests (400s instead of 500s, one error shape) were listed explicitly.

## Consequences

- Strong evidence that the rewrite changed nothing users rely on.
- The suite became the regression suite for later phases. When a known bug is fixed, its test is updated in the same pull request.
- The old backend and the harness's legacy mode were removed once the new API passed.
