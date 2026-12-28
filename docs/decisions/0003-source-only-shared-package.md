# 0003: Source-only shared package

**Status:** accepted (Phase 1, December 2026)

## Context

The API and web app need the same constants (statuses, roles, categories) and the same request validation.

## Decision

`packages/shared` ships TypeScript source with no build step. Its `exports` point at `src/index.ts`. The API's tsup bundle inlines it, and Vite compiles it for the web app. It contains only constants, zod schemas and types: no Node-only or browser-only code.

## Consequences

- No "remember to build shared first" step in development or deployment.
- Anything in the package must run in both Node and the browser.
- The web app must use the same zod major version as the package (zod 4).
