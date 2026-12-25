# Architecture

## System overview

```
 Browser ──► Vercel (static React app) ──HTTPS/JSON──► Render (Express API) ──► MongoDB Atlas
                                                            │
                                                            ├──► Cloudinary (event images, resource files)
                                                            └──► SMTP (password-reset emails)
```

- The web app is a static single-page app. Vercel serves `index.html` for every path (`vercel.json` rewrite) and React Router handles routing in the browser.
- The API is a single stateless Express process. All state lives in MongoDB; files live in Cloudinary.
- Authentication: `POST /api/auth/login` (or `/admin-login`) returns a JWT, which the web app stores and sends as `Authorization: Bearer <token>`. The API verifies the signature with `JWT_SECRET` and loads the user from the database on every request. (Phase 2 moves to short-lived tokens with an httpOnly refresh cookie.)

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
  test/                Test harness and fixtures
scripts/seed.ts        Development sample data
```

### Module pattern

Every area (`auth`, `bookings`, `events`, `inventory`, `tickets`, `notifications`, `uploads`, `msme`, `resources`, `startups`, `health`) has the same files:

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
3. In production, rate limits: failed `/api/auth` attempts and overall `/api` traffic.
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

### Roles

| Role | Can do |
| --- | --- |
| Anonymous | Browse events, inventory, published resources and startups; submit an application |
| `student` | Book, raise tickets, see own bookings/tickets/notifications/application, onboard an MSME |
| `msme` | Everything a student can, plus manage their MSME profile and support requests |
| `admin` | Manage everything. A single admin account whose credentials come from `ADMIN_*` environment variables |

## Web app (`apps/web`)

```
src/
  main.tsx, app/          App shell, providers, routes, 404 page
  features/<area>/        pages/, components/, hooks/, api.ts (the area's API calls), types
  components/ui/          shadcn/ui primitives (generated; kept close to upstream)
  components/layout/      Navbar, Footer
  lib/http.ts             Shared HTTP client: base URL, auth header, error messages
  hooks/                  Generic hooks (toast, mobile)
  styles/globals.css      Tailwind and theme variables
```

The API base URL comes from `VITE_API_BASE_URL` at build time.

## Testing

- **API**: HTTP-level tests per module (`supertest`) against `mongodb-memory-server`. Each test file runs in its own process with its own database and configuration (`src/test/harness.ts`). Before the TypeScript rewrite, this suite was run against the old JavaScript backend to prove the rewrite changed no behaviour (see [decision 0004](decisions/0004-characterisation-tests.md)).
- **Shared**: unit tests for validation helpers and schemas.
- **Web**: Vitest and Testing Library (jsdom). Coverage grows per module in Phase 3; end-to-end tests come in Phase 4.

## Data model

MongoDB collections (Mongoose model → collection): `User → users`, `Booking → bookings`, `Event → events`, `Inventory → inventories`, `Ticket → tickets`, `Notification → notifications`, `MSME → msmes`, `SupportRequest → supportrequests`, `Resource → resources`, `StartupApplication → startupapplications`. Field definitions live in each module's `*.model.ts`. Known data-shape problems (free-text dates, notifications tied only to tickets) are listed in [known-issues.md](known-issues.md).
