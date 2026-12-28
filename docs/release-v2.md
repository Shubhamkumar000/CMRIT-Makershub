# Releasing version 2

Version 2 replaces the old JavaScript app (`backend/` + `src/`) with the new platform in `apps/` in one release:
accounts and sessions, bookings, tickets, incubation, the startup feed, events, resources, MSME partners, the
recommendation engine and the new design. Production currently runs the old code, so release day does everything that
the per-phase sections of [deployment.md](deployment.md) describe, in one go.

Plan about 45 minutes at a quiet time (evening). Two people: one with Render, Vercel and Atlas access, one testing.

## Before the day

- [ ] The branch `platform-v2` is pushed to GitHub and a pull request into `main` is open, with green CI.
      (`platform-v2` is built on the cleaned history: never push the old local branches.)
- [ ] Optional but recommended: rehearse on a copy. Restore a production backup into a test database and run the
      migrations below against it with `-- --apply`; then run the app locally against it and click through the checks.
- [ ] Decide who runs the migration commands. They need Node 24, this repository (`npm ci`), and the production
      `MONGODB_URI` (from the team's secure note; never paste it in chat or commit it).

## On the day

### 1. Back up (optional)

There is little live data so far, so the team decided a backup is optional. If wanted: Atlas → cluster → **Backup** →
on-demand snapshot (paid tiers), or `mongodump --uri "<production URI>"` from a laptop.

### 2. Dry-run migration 001 (changes nothing)

```bash
MONGODB_URI="<production URI>" ADMIN_PASSWORD="any-12-chars-here" npm run migrate:001 --workspace @makershub/api
```

Check the numbers look sensible (accounts to update, accounts that will be asked to complete their profile).

### 3. Render settings (no deploy yet)

Render → the API service → **Settings**:

| Setting | New value |
| --- | --- |
| Root Directory | *(empty)* |
| Build Command | `npm ci --include=dev && npm run build:api` |
| Start Command | `npm run start:api` |
| Health Check Path | `/api/health` |

Render → **Environment**: keep `MONGODB_URI`, `ADMIN_*`, `CORS_ORIGINS`, Cloudinary and SMTP as they are, and add:

| Variable | Value |
| --- | --- |
| `APP_URL` | `https://cmrit-makershub.vercel.app` |
| `TRUST_PROXY_HOPS` | `2` |
| `ANTHROPIC_API_KEY` | optional: turns on AI application summaries and AI mentor suggestions |

Use **Save only** if offered. (If Render redeploys the old code on save, that's harmless: it ignores these values.)

### 4. Merge

- [ ] Merge the pull request into `main`. Vercel and Render deploy automatically.
- [ ] Render logs show `API listening`; `https://cmrit-makershub.onrender.com/api/health` returns `"status":"OK"`.

### 5. Migrations, in order, right after the deploy

Each is a dry run first (read the output), then the same command with `-- --apply`. All are safe to repeat.

```bash
export MONGODB_URI="<production URI>" ADMIN_PASSWORD="any-12-chars-here"
npm run migrate:001 --workspace @makershub/api -- --apply   # accounts and sessions
npm run migrate:002 --workspace @makershub/api              # bookings, tickets, inventory, notifications
npm run migrate:002 --workspace @makershub/api -- --apply
npm run migrate:003 --workspace @makershub/api              # applications and startups
npm run migrate:003 --workspace @makershub/api -- --apply
npm run migrate:004 --workspace @makershub/api              # events, MSME, the five faculty startups
npm run migrate:004 --workspace @makershub/api -- --apply
npm run migrate:005 --workspace @makershub/api              # rooms and equipment types
npm run migrate:005 --workspace @makershub/api -- --apply
npm run demo:content --workspace @makershub/api              # demo events, machines, rooms, resources
npm run demo:content --workspace @makershub/api -- --apply
unset MONGODB_URI ADMIN_PASSWORD
```

`demo:content` only adds what is missing (it never deletes or changes anything). Everything it adds can be edited or
deleted in the admin area: events (Delete or Archive), inventory and resources (Delete).

### 6. Smoke test (live site)

- [ ] Home page loads with the campus photos; events show; "Our Startups" opens the feed with the faculty startups.
- [ ] Register a test student at `/login`, log in, book a slot at `/book`, report an issue at `/report`.
- [ ] `/admin/login` works; the admin sees the booking, the ticket and the overview.
- [ ] `/msme/connect` sends a request that appears under Admin → MSME partners.
- [ ] An older account is asked to complete its profile after logging in.

### 7. Tidy up (only once everything works)

- [ ] Render → Environment: delete `JWT_SECRET`, `OTP_HMAC_SECRET`, `LOGIN_RATE_LIMIT_MAX`, `RESET_RATE_LIMIT_MAX`.
- [ ] Vercel → Environment: delete `VITE_API_BASE_URL`.

### If something goes wrong

Render → Deploys → previous deploy → **Rollback**, and put back the old settings (Root Directory `backend`, its old build
and start commands). Vercel → Deployments → previous → **Promote to Production**. The migrations keep the old fields, so
the old code still reads the data. Restore the backup only if data was damaged.

## After the release

- [ ] Tell everyone to log in again (sessions replaced the old tokens).
- [ ] Admin → **Inventory**: real prices and unit counts; set each room's seats and floor; put projectors and screens
      inside their rooms; add photos of the machines (until then the site shows a fitting stock photo).
- [ ] Admin → **Settings**: CMRIT discount, holidays, repair-time estimates.
- [ ] Admin → **Mentors**: add the faculty mentors with their CMRIT emails.
- [ ] Admin → **Startups**: invite each faculty startup's founder from its Team tab; ask founders to add pitch videos.
- [ ] Admin → **Events**: check dates, add posters (events without one get a generated poster) and archive old ones.
- [ ] Admin → **Resources**: add the first schemes, templates and guides.
- [ ] Email: once SMTP is confirmed working, consider `REQUIRE_EMAIL_VERIFICATION=true` (see deployment.md).
- [ ] Rotate the credentials that were shared as a file (database password, Cloudinary key, SMTP password, admin
      password): see "Secret rotation" in deployment.md.
- [ ] Hosting: decide on an always-on Render instance or an uptime ping (the free tier sleeps; first load ~25 s).
