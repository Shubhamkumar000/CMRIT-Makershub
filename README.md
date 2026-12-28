# CMRIT MakerHub

The platform for CMRIT's MakerSpace and incubation centre:

- **Startup and idea incubation**: founders apply with a guided form; admins review with an AI summary, schedule meetings and incubate. Incubated startups get a startup dashboard (team, progress updates, milestones, meetings with notes, mentors, budget record, messages with the centre) and a place on the public startup feed.
- **Mentors**: faculty listed by the admin; suggestions matched to what the founders want from a mentor (AI-picked when an AI key is set); requests by email, accepted from the mentor's own account.
- **Bookings**: anything in the inventory, by the hour, in time slots up to 7 days ahead. Double booking is impossible, CMRIT students and faculty get the admin's discount, and members pay at the accounts section with a PDF invoice.
- **Issue tickets**: members report problems with anything in the catalogue (or anywhere else), with photos and whether it can still be used. Admins reply, assign and resolve them.
- **Recommendation engine** (the team's research project): when a fault threatens a booking or event, it estimates the chance the repair is done in time and suggests waiting, moving to a suitable free room or machine, rescheduling or going ahead, by expected disruption. The admin decides with one click; the app moves the booking and tells the member, and every decision and outcome is logged.
- **Inventory**: admins manage machines, rooms, computers, furniture and facilities; booking and reporting follow automatically.
- **Notifications**: an in-app bell for members and admins.
- **Events and hackathons**: drafts, publishing, event pages with registration links and results, archive.
- **Resources**: a public library of guides, schemes, templates and links written by the incubation centre.
- **MSME partners**: a public "Connect your business" form, admin review and onboarding by email invitation, and a business dashboard with support requests, meetings and messages.
- **Admin overview**: one page with everything that needs attention.
- **Admin panel and user panel.**

Live: frontend at <https://cmrit-makershub.vercel.app>, API on Render. See [docs/deployment.md](docs/deployment.md).

## Repository layout

```
apps/
  api/        REST API: Node, Express 5, TypeScript, MongoDB (Mongoose)
  web/        Web app: React 18, Vite, TypeScript, Tailwind, shadcn/ui
packages/
  shared/     Domain constants, validation schemas and types used by both apps
docs/         Architecture, deployment, security, known issues, decisions
```

How the pieces fit together: [docs/architecture.md](docs/architecture.md).

## Getting started

**Prerequisites:** Node.js 24 (see `.nvmrc`; `nvm use` picks it up) and a MongoDB replica set you can safely write to (bookings use transactions). Options:
- a personal Atlas cluster;
- Docker: `docker run -d -p 27017:27017 mongo:8 --replSet rs0`, then once `docker exec <container> mongosh --eval "rs.initiate()"`, and use `?directConnection=true` in the URI;
- a local `mongod --replSet rs0`, initiated the same way.

**Never develop against the production database.**

```bash
npm install                                   # installs all workspaces
cp apps/api/.env.example apps/api/.env        # then fill in the required values
npm run seed --workspace @makershub/api       # optional: sample admin, events and catalogue (wipes those collections)
npm run dev                                   # API on :5000 and web app on :8080
```

`apps/api/.env` needs at least `MONGODB_URI` and `ADMIN_PASSWORD` (12+ characters). The API refuses to start and says what is wrong if any of them is missing or weak. The web app calls the API at `/api` on its own origin; in development Vite forwards that to `http://localhost:5000` (override with `VITE_DEV_API_TARGET`).

Users register at `/login` as **Student** or **Faculty** (with a `@cmrit.ac.in` email) or **Others** (visitors). Without SMTP settings, emails are skipped and logged, and accounts work unverified.

Admin login is at `/admin/login` with `ADMIN_USERNAME` (default `admin`) or `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. There are no default credentials.

## Scripts

Run from the repository root.

| Command | What it does |
| --- | --- |
| `npm run dev` | API and web app in watch mode |
| `npm run check` | Everything CI runs: lint, format check, typecheck, tests, builds |
| `npm test` | All tests (the API tests start an in-memory MongoDB; the first run downloads it) |
| `npm run lint` / `npm run format` | ESLint / Prettier (write) |
| `npm run typecheck` | TypeScript in every workspace |
| `npm run build` | Production builds of the web app (`apps/web/dist`) and API (`apps/api/dist`) |
| `npm run seed --workspace @makershub/api` | Development sample data; refuses production and non-local databases |
| `npm run smoke --workspace @makershub/api` | Runs the built API (`dist/`) against a throwaway database, as production does |
| `npm run migrate:001 --workspace @makershub/api` | Account-types migration (dry run; add `-- --apply` to write) |
| `npm run migrate:002 --workspace @makershub/api` | Phase 3 data migration: inventory, bookings, tickets, notifications (dry run; add `-- --apply` to write) |
| `npm run migrate:004 --workspace @makershub/api` | Phase 3.5 data migration: events, MSME records, faculty startups on the feed (dry run; add `-- --apply` to write) |
| `npm run migrate:005 --workspace @makershub/api` | Phase 4 data migration: rooms, equipment and fault types for the recommendation engine (dry run; add `-- --apply` to write) |
| `npm run export:repair-history --workspace @makershub/api -- file.csv` | Exports resolved and open tickets to train the repair-time model (see docs/deployment.md) |
| `npm run migrate:003 --workspace @makershub/api` | Phase 3.4 data migration: startup applications and existing startups (dry run; add `-- --apply` to write) |

## Working on the code

- Branch from `main` and open a pull request; CI must pass before merging. Don't commit directly to `main`: it deploys to production.
- Keep the module structure: API code lives in `apps/api/src/modules/<area>/` (model, routes, controller, service); web code in `apps/web/src/features/<area>/`.
- Statuses, categories and request validation belong in `packages/shared`, so the API and the web app can never disagree.
- Every bug fix comes with a test that fails without the fix. Changes to stored data come with a migration script.
- Secrets live only in `.env` files (git-ignored) and in the hosting dashboards. Never paste them into code, docs, issues or chat.

## Documentation

- [Architecture](docs/architecture.md): how the system is put together
- [Releasing version 2](docs/release-v2.md): the release-day checklist (Render settings, migrations, smoke test)
- [Deployment](docs/deployment.md): hosting, environment variables, releasing, rollback, secret rotation
- [Security](docs/security.md): how secrets are handled, accepted dependency advisories
- [Known issues](docs/known-issues.md): the bugs still being fixed, and the phase each one belongs to
- [Decisions](docs/decisions/): why the main technical choices were made
