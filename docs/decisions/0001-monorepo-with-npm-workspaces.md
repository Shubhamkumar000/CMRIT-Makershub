# 0001: Monorepo with npm workspaces

**Status:** accepted (Phase 1, December 2026)

## Context

The frontend lived at the repository root and the backend in `backend/`, each with its own lockfile and tooling. Statuses and categories were defined twice, once per side, and drifted apart (for example, students saw every booking as "Pending").

## Decision

One repository with npm workspaces: `apps/web`, `apps/api` and `packages/shared`. One lockfile, one ESLint and Prettier configuration, one CI pipeline. npm rather than pnpm or Turborepo: it is what the hosts (Vercel, Render) use by default, and the repository is small enough not to need a build orchestrator.

## Consequences

- Shared code is imported, not copied.
- Hosting settings point at the root and select a workspace (`npm run build:web`, `npm run build:api`).
- Installing anything installs the whole workspace; acceptable at this size.
