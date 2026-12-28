# Architecture

## System overview

```
 Browser ──► Vercel (static React app) ──HTTPS/JSON──► Render (Express API) ──► MongoDB Atlas
                                                            │
                                                            ├──► Cloudinary (event images, resource files)
                                                            └──► SMTP (account, invitation and notice emails)
```

- The web app is a static single-page app. Vercel serves `index.html` for every path (`vercel.json` rewrite) and React Router handles routing in the browser.
- The API is a single stateless Express process. All state lives in MongoDB; files live in Cloudinary.
- The web app calls the API on its own origin at `/api`. Vercel rewrites that path to Render, and in development Vite proxies it. Keeping requests same-origin makes the session cookie first-party.
- Authentication uses server-side sessions. Logging in (`POST /api/auth/login`, or `/admin-login` for the admin) creates a session document and sets an `httpOnly`, `SameSite=Lax` cookie (`mh_session`, `Secure` in production) holding a random token. Only the token's SHA-256 hash is stored. Every request looks the session and user up, so logout, password changes and blocking take effect immediately. Sessions expire after `SESSION_TTL_DAYS` (default 30) without use. See [decision 0005](decisions/0005-server-side-sessions.md).

## Monorepo

npm workspaces: `apps/api`, `apps/web` and `packages/shared`. One `package-lock.json` at the root, one ESLint and Prettier configuration, and a shared `tsconfig.base.json`.

`packages/shared` is a source-only TypeScript package (no build step). The API's production bundle (tsup) inlines it, and Vite compiles it directly for the web app. It holds:

- **Constants**: every status, role, category and type list (`TICKET_STATUSES`, `APPLICATION_STATUSES` and so on). Mongoose models and the web app both import them, so they cannot drift apart.
- **Request schemas** (zod): the validation for every request body, with the user-facing error messages.
- **Types** inferred from the schemas (`CreateTicketInput` and so on).

## API (`apps/api`)

```
src/
  server.ts            Entry point: connect to the database, listen, shut down gracefully on SIGTERM
  app.ts               createApp(): middleware, routes, error handling. No side effects, so tests can build it.
  routes.ts            Mounts every module router under /api
  config/env.ts        Validates environment variables at startup (zod); exits with a clear list of problems
  db/connect.ts        MongoDB connection
  lib/                 logger (pino), errors (AppError), mailer, storage (Cloudinary), crypto, regex helpers
  middleware/          auth, validateBody, error handler, rate limits, uploads (multer)
  modules/<area>/      One folder per business area (see below)
scripts/migrations/    Data migrations (dry run by default)
scripts/smoke-test.ts  Runs the built server like production (also run in CI)
  test/                Test harness and fixtures
scripts/seed.ts        Development sample data
```

### Module pattern

Every area (`auth`, `users`, `admin-users`, `bookings`, `events`, `inventory`, `tickets`, `notifications`, `uploads`, `msme`, `resources`, `startups`, `health`) follows the same pattern:

| File | Responsibility |
| --- | --- |
| `<area>.model.ts` | Mongoose schema and model; enum values come from `@makershub/shared` |
| `<area>.routes.ts` | URL → middleware (auth, role, `validateBody(schema)`) → controller |
| `<area>.controller.ts` | HTTP only: read params/body, call the service, shape the JSON response |
| `<area>.service.ts` | Business rules and database access; throws `AppError` for expected failures |
| `<area>.test.ts` | HTTP-level tests against a real (in-memory) MongoDB |

### Request lifecycle

1. `pino-http` logs the request (authorization headers and passwords are redacted).
2. CORS, then helmet security headers.
3. Rate limits (every environment): failed logins per IP and email, email-sending requests, the public MSME form, and overall `/api` traffic.
4. JSON body parsing (10 MB limit).
5. The route: `authenticate` / `optionalAuthenticate`, then a role check (`requireAdmin`, `requireStudentOrMsme`), then `validateBody(schema)`, which replaces `req.body` with the parsed, typed value and drops unknown fields.
6. Controller → service → model.
7. Errors (thrown or rejected; Express 5 forwards async errors) reach the central error handler.

### Errors

Every error response has the same shape:

```json
{ "message": "Name is required", "code": "VALIDATION_ERROR", "errors": [{ "path": "name", "msg": "Name is required" }] }
```

`errors` is present for validation failures. Expected failures are thrown as `AppError` (`badRequest`, `notFound`, `forbidden` and so on). Mongoose cast/validation errors, malformed JSON and upload errors become 400s. Anything unexpected is logged and returned as a 500 without internal details.

### Accounts, roles and access

Every account has one **account type** (who the person is) and any number of **roles** (what they can additionally do). See [decision 0006](decisions/0006-account-types-and-roles.md).

| Account type | Registers with | Details |
| --- | --- | --- |
| `student` | a `@cmrit.ac.in` email | USN, phone |
| `faculty` | a `@cmrit.ac.in` email | department, HOD name, phone |
| `visitor` ("Others") | any email | institution, place, purpose, phone |
| `admin` | n/a: the single system account from `ADMIN_*` variables | n/a |

| Access | Who |
| --- | --- |
| Anonymous | Browse events, inventory, published resources and startups; submit an application |
| Member (`requireMember`) | Students, faculty and visitors with a completed profile: book, raise tickets, onboard an MSME, see their own records |
| `msme` role | Members who onboarded an MSME: manage their MSME profile and support requests |
| Admin (`requireAdmin`) | Everything, including the users screen (search, block/unblock) |

Accounts created before account types existed have `accountType: null`. They log in normally but must complete their profile before member actions (`PROFILE_INCOMPLETE`). Blocked accounts cannot log in, and blocking ends their sessions. When `REQUIRE_EMAIL_VERIFICATION=true`, accounts must click the emailed link before logging in.

## Web app (`apps/web`)

```
src/
  main.tsx, app/          App shell, providers, routes, 404 page
  features/<area>/        pages/, components/, hooks/, api.ts (the area's API calls), types
  components/ui/          shadcn/ui primitives (generated; kept close to upstream)
  components/layout/      Navbar, Footer, PageHeader, Panel, CampusBackdrop, ScrollManager
  components/motion/      Shared animations (reveal on scroll, count-up, page fade); honour "reduce motion"
  lib/http.ts             Shared HTTP client: base URL, auth header, error messages
  lib/photos.ts           Fallback photos (campus and free stock, see assets/stock/SOURCES.md)
  hooks/                  Generic hooks (toast, mobile)
  styles/globals.css      Tailwind and theme variables
```

Server data is loaded with TanStack Query (`useQuery`/`useMutation`) in the newer pages: bookings, tickets, inventory, settings and notifications. The admin area is a nested route with its own layout (`features/admin/layout`).

Pages are loaded on demand (`app/lazyPage.tsx`): the first download holds the home, login and not-found pages, and each other page arrives when it is first opened. After a release, an old tab that asks for a removed file reloads once. `ScrollManager` opens new pages at the top, scrolls to `#section` links and restores the position on Back/Forward.

Design: IBM Plex Sans, the CMRIT logo blue as the primary colour, the campus photo behind public pages with content on light panels, Fluent UI colour icons for menus and cards, and a generated typographic poster (`EventPoster`) for events without one.

Auth state lives in one place: `AuthProvider` (`features/auth`) loads `/api/auth/me` once and is read through `useAuth()`. Routes are protected in `app/guards.tsx` (`RequireAuth`, `RequireMember`, `RequireAdmin`). The API is always called at `/api` on the same origin (`lib/http.ts`), and a 401 from any call resets the auth state.

## Testing

- **API**: HTTP-level tests per module (`supertest`) against `mongodb-memory-server`, run as a single-member replica set because bookings use transactions. Time-dependent rules use `lib/clock.ts`, which tests can pin. Each test file runs in its own process with its own database and configuration (`src/test/harness.ts`). Before the TypeScript rewrite, this suite was run against the old JavaScript backend to prove the rewrite changed no behaviour (see [decision 0004](decisions/0004-characterisation-tests.md)).
- **Shared**: unit tests for validation helpers and schemas.
- **Web**: Vitest and Testing Library (jsdom). Coverage grows per module in Phase 3; end-to-end tests come in Phase 4.

## Data model

MongoDB collections (Mongoose model → collection):

| Model | Collection | Notes |
| --- | --- | --- |
| `User` | `users` | |
| `Session` | `sessions` | TTL-indexed |
| `Inventory` | `inventories` | The catalogue: bookable and reportable items, nesting via `parentId` |
| `Booking` | `bookings` | Snapshot of item, member and price |
| `SlotClaim` | `slotclaims` | The double-booking guard ([decision 0007](decisions/0007-time-slot-bookings.md)) |
| `Ticket` | `tickets` | Comments and history embedded |
| `Recommendation` | `recommendations` | One per (ticket, booking or event at risk): latest evaluation, advice history, decision, outcome |
| `Notification` | `notifications` | Expire after 90 days (TTL on `expiresAt`) |
| `Settings` | `settings` | Admin booking settings |
| `Counter` | `counters` | Invoice and ticket numbers |
| `Event` | `events` | |
| `MSME` | `msmes` | |
| `SupportRequest` | `supportrequests` | |
| `Resource` | `resources` | |
| `StartupApplication` | `startupapplications` | |

Field definitions live in each module's `*.model.ts`. Known data-shape problems are listed in [known-issues.md](known-issues.md).

### Bookings, tickets and notifications

- **Bookings**: members pick an item from the inventory, a date and one run of one-hour slots. The API checks the calendar rules (`packages/shared/src/schedule.ts`), computes the price, and writes the booking with its slot claims in one transaction. See [decision 0007](decisions/0007-time-slot-bookings.md).
- **Tickets**: raised against an inventory item or a described location; numbered, with comments, photos, a status history, a fault type and a severity. Resolved tickets close themselves after 7 days. This is checked when tickets are read, so no scheduler is needed. The engine sets the priority.
- **Recommendation engine** (`modules/recommendations`, [decision 0011](decisions/0011-recommendation-engine.md)). Implements the research decision support:
  - it finds the bookings and events a fault puts at risk (`subjects.ts`);
  - it predicts the repair time in working hours (`predictor.ts`: starting guess, then learned log-normal with censoring, then the exported LightGBM M3+M4);
  - it ranks wait / move / reschedule / go ahead by expected cost (`engine/decide.ts`, the research model's eq. 4–7);
  - it stores each recommendation with the admin's decision and the outcome;
  - it carries out the decision (moving a booking's slots in one transaction, moving an event, or cancelling with a message).

  `engine.parity.test.ts` and `repair-model.test.ts` check it against the Python reference in `research/recommendation-engine`.
- **Notifications**: in-app only, one document per recipient, with a link to open. Sending one never fails the action that caused it.

### Incubation: applications, startups, mentors, meetings, feed

See [decision 0009](decisions/0009-incubation-startups-and-feed.md).

| Collection | What it holds |
| --- | --- |
| `startupapplications` | Applications (`track`, validated `answers`, stage, `events` history with messages and internal notes, `startupId` once incubated) |
| `insights` | AI results per subject (application summary, mentor suggestions) with model, prompt version and input fingerprint |
| `jobs` | Background work queue (AI calls): retried with back-off, locks expire after a crash |
| `startups` | Incubated startups: public `profile` (media, sections), `feed` state, lifecycle, discontinue request, message read markers |
| `startupmembers` | Team membership (founder, co-founder, member). This is what grants dashboard access |
| `startupinvites` | Team invites by email (14 days) |
| `progressupdates`, `milestones`, `budgetentries`, `startupmessages`, `connectrequests` | Per-startup records |
| `mentors`, `mentorships` | Mentor profiles listed by the admin; requests and accepted mentorships |
| `meetings` | Application review and startup meetings: participants, link, notes tagged by role |

The application forms are data in `packages/shared/src/application-forms.ts`; the web renders them and the API validates with the same definitions. Access to a startup is resolved per request in `apps/api/src/modules/startups/startup.access.ts`. The AI provider is behind `apps/api/src/modules/ai/ai.provider.ts`; tests replace it with a fake.

### Events, resources and MSME partners

See [decision 0010](decisions/0010-events-resources-msme.md).

| Collection | What it holds |
| --- | --- |
| `events` | Events with real start/end times, card and page fields, registration link and deadline, results; `draft` / `published` / `archived` (never deleted) |
| `resources` | Articles, guides, templates and links; `Draft` / `Published` |
| `msmeapplications` | "Connect your business" requests: business and contact details, support wanted, review history, the invitation (token hash, expiry, accepted) |
| `msmes` | Onboarded MSME partners (the business dashboard): details, status, owner account, message read markers |
| `supportrequests` | A partner's requests for support, with history, comments and what the centre provided |
| `businessmessages` | The thread between a partner and the incubation centre |

The admin area opens on an overview (`/api/admin/overview`) that counts what needs attention in every module.
