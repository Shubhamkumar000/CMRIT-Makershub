# Security

## Reporting a problem

Report suspected vulnerabilities privately to the maintainers, not in a public issue.

## Secrets

- Secrets live only in git-ignored `.env` files on developer machines and in the Render/Vercel dashboards. `.gitignore` ignores every `.env*` file except `.env.example`.
- The API refuses to start with a missing or weak `ADMIN_PASSWORD`, and rejects values that have been published (the old README defaults). Logins are server-side sessions (random tokens stored hashed in the database), so there is no signing secret to leak.
- Production secrets were once committed to this repository's history (a `backend/.env` file, removed in April 2026). Treat those values as compromised: they must be rotated and never reused. See [deployment.md](deployment.md#secret-rotation) for the rotation procedure.
- Logs redact authorization headers, cookies, passwords and reset tokens. Password-reset codes are never logged and are stored only as SHA-256 hashes.

## Protections in place

- Sessions: random 256-bit tokens in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production). The browser's JavaScript never sees them, and only their hashes are stored. Logout, "log out on all devices", password change/reset and blocking end sessions immediately.
- CSRF: `SameSite=Lax` cookies, plus a production check that refuses data-changing requests whose `Origin` isn't in `CORS_ORIGINS`.
- Passwords: bcrypt hashes; new passwords need 8+ characters with an uppercase letter, a lowercase letter and a number. Password-reset and password-change codes are random, single-use, expire after 15 minutes and lock after 5 wrong attempts (counted atomically). The reset and resend-verification endpoints give the same answer whether or not an account exists.
- Email verification links are random, single-use, expire after 24 hours and are stored hashed.
- The admin account can sign in only through the admin login, and its stored password is kept in step with `ADMIN_PASSWORD`.
- Every request body is validated against a schema, and unknown fields are dropped (no mass assignment).
- User search text is escaped before it is used in database regular expressions.
- Rate limiting applies in every environment, keyed on the visitor's real IP (`TRUST_PROXY_HOPS`):
  - failed logins and reset codes, per IP **and email address**, so a shared campus IP or a page left open never locks others out (checking whether you're logged in never counts);
  - requests that send email (register, forgot password, resend verification), per IP, plus at most one such email a minute per account;
  - the public "Connect your business" form, a few per IP per hour;
  - all API traffic, a broad limit against floods.
- CORS allow-list in production; Helmet security headers on the API and basic security headers on the web app (vercel.json).
- Students and faculty must register with a `@cmrit.ac.in` address; the admin email cannot be registered or claimed.
- The dev server listens on localhost only.

Planned: a Content-Security-Policy and an access review (Phase 4).

## Accepted dependency advisories

Reviewed on 2026-12-25. `npm audit` still reports these; none is exploitable in how this project uses the package. Review again at every dependency upgrade, and no later than Phase 4.

| Package | Advisory | Why it is accepted | Resolution |
| --- | --- | --- | --- |
| `vitest` 3, `@vitest/mocker`, `tinypool` | GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr | Test tooling only: never deployed, and exploitable only through malicious test files or test-runner options | Vitest 5 (needs Vite 7) in the Phase 4 frontend upgrade |
| `react-router` 6 | GHSA-wrjc-x8rr-h8h6, GHSA-7m2v-44vx-v55w, GHSA-x8j4-g9rr-8j87, GHSA-337j-9hxr-rhxg | The open-redirect issues need user-controlled paths passed to `navigate`/`<Link>`; this app only navigates to internal constants and API ids. The SSR issue doesn't apply (client-only app). The ReDoS issue can only slow the user's own browser. | React Router 7 in the Phase 4 frontend upgrade |
