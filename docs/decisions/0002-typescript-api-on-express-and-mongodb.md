# 0002: TypeScript API on Express 5 and MongoDB

**Status:** accepted (Phase 1, December 2026)

## Context

The backend was untyped JavaScript on Express 4, with validation, error handling and authorisation repeated in every route. Production data already lives in MongoDB Atlas.

## Decision

- Rewrite the API in strict TypeScript, structured as modules (model, routes, controller, service).
- Stay on **Express** (now v5, which forwards async errors natively) and **MongoDB with Mongoose** (now v9). Moving to another framework or database would add migration risk without solving any problem we have.
- **zod** for configuration and request validation, **pino** for structured logs, **tsup** to bundle the production build.

## Consequences

- Type errors are caught at build time; request bodies are validated and typed at the edge.
- Existing data needs no migration for the rewrite itself.
- Mongoose 9 types are strict about enum values, which pushes filters to validate their inputs (done via `isOneOf`).
