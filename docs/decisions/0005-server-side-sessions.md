# 0005: Server-side sessions in an httpOnly cookie

**Status:** accepted (Phase 2, December 2026)

## Context

The app stored a 7-day JWT in `localStorage` and sent it as a bearer token. Any script running on the page could read it (an XSS bug would leak every session), and one session couldn't be revoked: logging out, changing a password or banning someone had no effect until the token expired.

## Options considered

1. **Short-lived JWT plus a refresh token in an httpOnly cookie.** Stateless reads, but revocation still waits up to the access token's lifetime. It also needs refresh logic, retry-on-401, and handling for several tabs refreshing at once.
2. **Server-side sessions: a random token in an httpOnly cookie, looked up on every request.** One extra indexed query per request, which is negligible at this scale. Revocation is instant and the frontend needs no token handling.

## Decision

Option 2.
- Cookie `mh_session`: `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/api`.
- The `sessions` collection stores only SHA-256 hashes. Sliding expiry of `SESSION_TTL_DAYS` (default 30), with a TTL index cleaning up expired sessions.
- The browser reaches the API on its own origin: a Vercel rewrite `/api/* → Render`, and a Vite proxy in development. The cookie is therefore first-party and unaffected by third-party-cookie blocking.
- CSRF: `SameSite=Lax`, plus a production check that rejects data-changing requests from origins outside `CORS_ORIGINS`.

## Consequences

- Logout, "log out on all devices", password changes and blocking take effect immediately.
- The frontend never handles tokens. A 401 anywhere resets the auth state.
- Every API request touches the database for the session. Fine now; revisit with caching if traffic grows a lot.
- Vercel preview deployments, which proxy to the production API, are read-only, because their origin isn't allowed to change data.
