# Security

## Reporting a problem

Report suspected vulnerabilities privately to the maintainers, not in a public issue.

## Secrets

- Secrets live only in git-ignored `.env` files on developer machines and in the Render/Vercel dashboards. `.gitignore` ignores every `.env*` file except `.env.example`.
- The API refuses to start with a missing or weak `JWT_SECRET` or `ADMIN_PASSWORD`, and rejects values that have been published (the old README defaults).
- Production secrets were once committed to this repository's history (a `backend/.env` file, removed in April 2026). Treat those values as compromised: they must be rotated and never reused. See [deployment.md](deployment.md#secret-rotation) for the rotation procedure.
- Logs redact authorization headers, cookies, passwords and reset tokens. Password-reset codes are never logged and are stored only as SHA-256 hashes.

## Protections in place

- Passwords are hashed with bcrypt. Password-reset codes are random, single-use, expire after 15 minutes and lock after 5 wrong attempts. The reset endpoint gives the same answer whether or not an account exists.
- The admin account can sign in only through the admin login, and its stored password is kept in step with `ADMIN_PASSWORD`.
- Every request body is validated against a schema, and unknown fields are dropped (no mass assignment).
- User search text is escaped before it is used in database regular expressions.
- Production-only protections: rate limiting on failed auth attempts and on all API traffic, and a CORS allow-list. Helmet security headers apply in all environments.
- The dev server listens on localhost only.

Planned: short-lived access tokens with httpOnly refresh cookies (Phase 2), a Content-Security-Policy and an access review (Phase 4).

## Accepted dependency advisories

Reviewed on 2026-12-25. `npm audit` still reports these; none is exploitable in how this project uses the package. Review again at every dependency upgrade, and no later than Phase 4.

| Package | Advisory | Why it is accepted | Resolution |
| --- | --- | --- | --- |
| `vitest` 3, `@vitest/mocker`, `tinypool` | GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr | Test tooling only: never deployed, and exploitable only through malicious test files or test-runner options | Vitest 5 (needs Vite 7) in the Phase 4 frontend upgrade |
| `react-router` 6 | GHSA-wrjc-x8rr-h8h6, GHSA-7m2v-44vx-v55w, GHSA-x8j4-g9rr-8j87, GHSA-337j-9hxr-rhxg | The open-redirect issues need user-controlled paths passed to `navigate`/`<Link>`; this app only navigates to internal constants and API ids. The SSR issue doesn't apply (client-only app). The ReDoS issue can only slow the user's own browser. | React Router 7 in the Phase 4 frontend upgrade |
