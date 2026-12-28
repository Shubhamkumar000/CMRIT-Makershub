# Deployment

## Where things run

| Part | Host | Deploys from | Config in repo |
| --- | --- | --- | --- |
| Web app | Vercel: `cmrit-makershub.vercel.app` | `main` (production); other branches get preview URLs | `vercel.json` |
| API | Render (free tier): `cmrit-makershub.onrender.com` | `main` | `render.yaml` (reference) |
| Database | MongoDB Atlas: cluster `cluster0`, database `cmrit-makerspace` | n/a | n/a |
| Files | Cloudinary | n/a | n/a |
| Email | SMTP (verification links, password codes, invitations, meeting and MSME emails) | n/a | n/a |

Pushing to `main` deploys both apps, so everything reaches `main` through a reviewed pull request with green CI.

The free Render instance sleeps after inactivity, so the first request after a quiet period takes about 25 seconds. Fixing this is planned for Phase 4 (an always-on instance or an uptime ping).

## Web app (Vercel)

`vercel.json` makes Vercel:
- install the whole workspace (`npm ci`) and build the web workspace (`npm run build:web`), serving `apps/web/dist`;
- **forward `/api/*` to the Render API**, so the browser only ever talks to the Vercel domain and the session cookie is first-party;
- rewrite every other path to `index.html`, so refreshing a deep link works.

The project's **Root Directory stays the repository root**; `vercel.json` overrides the build settings. No environment variables are needed. The old `VITE_API_BASE_URL` is no longer read and can be deleted.

Preview deployments forward `/api` to the production API too. Their origin isn't in `CORS_ORIGINS`, so the API refuses their data-changing requests (logins included): previews are read-only. Vercel's proxy waits up to 120 seconds, which covers Render's cold start.

## API (Render)

| Setting | Value |
| --- | --- |
| Root Directory | *(empty: repository root)* |
| Build Command | `npm ci --include=dev && npm run build:api` |
| Start Command | `npm run start:api` |
| Health Check Path | `/api/health` |
| Node version | from `.nvmrc` (24) |

`--include=dev` is needed because the TypeScript build tools are devDependencies, and with `NODE_ENV=production` npm would otherwise skip them.

### Environment variables

The API validates these at startup and **refuses to start** with a clear message if a required value is missing or weak. The full list with comments is in `apps/api/.env.example`.

| Variable | Required | Notes |
| --- | --- | --- |
| `NODE_ENV` | yes | `production` on Render. Turns on the CORS allow-list and secure cookies (rate limits are always on). |
| `MONGODB_URI` | yes | Atlas connection string |
| `ADMIN_PASSWORD` | yes | 12+ characters; the published old default is rejected |
| `ADMIN_USERNAME`, `ADMIN_EMAIL` | no | Default `admin` / `admin@cmrit.ac.in` |
| `CORS_ORIGINS` | in production | Comma-separated, e.g. `https://cmrit-makershub.vercel.app`. Also the allow-list for data-changing requests. |
| `APP_URL` | in production | The web app's URL, used in email links, e.g. `https://cmrit-makershub.vercel.app` |
| `REQUIRE_EMAIL_VERIFICATION` | no | `true` blocks login until the emailed link is clicked. Default `false`. The API refuses to start with `true` unless SMTP is set up. |
| `SESSION_TTL_DAYS` | no | Days a session stays valid without use. Default 30. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Uploads return an error until all three are set |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | for email | `SMTP_FROM` must be the real sending mailbox. `EMAIL_USER` / `EMAIL_PASS` / `EMAIL_FROM` are still accepted |
| `SMTP_SECURE` | no | `true` for TLS from the start; automatic on port 465 |
| `ANTHROPIC_API_KEY` | no | Turns on AI application summaries and mentor suggestions. Without it the platform works without them |
| `AI_MODEL` | no | Default `claude-opus-5-5` |
| `JOB_WORKER` | no | `on` (default) runs background jobs (AI summaries) in the API process; `off` stops them |
| `TRUST_PROXY_HOPS` | **yes on Render: `2`** | How many proxies add `X-Forwarded-For`. In production Vercel forwards `/api/*` to Render, so it is `2`; with the default `1` every visitor looks like a Vercel server and they all share one rate limit |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | no | Defaults: 15 minutes, 2000 requests per IP (a campus shares one IP), 30 failed logins per IP and email address |
| `EMAIL_RATE_LIMIT_MAX` | no | Register / forgot password / resend verification requests per IP per window. Default 60. Each account also gets at most one such email a minute |
| `PUBLIC_FORM_RATE_LIMIT_MAX` | no | "Connect your business" submissions per IP per hour. Default 5 |
| `DNS_SERVERS` | no | e.g. `8.8.8.8,1.1.1.1`. The old backend hard-coded these; only set it if the database host does not resolve. |
| `LOG_LEVEL` | no | Default `info` in production |

## Releasing

The first release of version 2 (from the old app) has its own checklist: [release-v2.md](release-v2.md).

1. Merge the pull request into `main` once CI is green.
2. Vercel and Render build and deploy automatically. Render waits for `/api/health` before switching traffic, and the old instance finishes in-flight requests (graceful shutdown on `SIGTERM`).
3. Check `https://cmrit-makershub.onrender.com/api/health` and log in on the live site.

### Rolling back

- **Vercel:** Deployments → pick the previous production deployment → *Promote to Production*.
- **Render:** the service → Events/Deploys → previous deploy → *Rollback*. If the rollback crosses a change to the build settings (such as the monorepo switch below), restore the old settings too.
- **Code:** `git revert` the merge commit on a branch and merge it through a pull request.

## One-time: switching Render to the monorepo (Phase 1 merge)

Phase 1 moved the backend from `backend/` to `apps/api/` and converted it to TypeScript. The existing Render service still points at `backend/`, so merging Phase 1 without updating it will fail the deploy (the old version keeps running, but nothing new deploys). Do this together:

1. In Render → service → **Settings**, set Root Directory, Build Command, Start Command and Health Check Path as in the table above. Don't trigger a deploy yet.
2. In Render → **Environment**, confirm the required variables above are set. `ADMIN_PASSWORD` and `CORS_ORIGINS` are mandatory. (`JWT_SECRET` is no longer used and can be deleted.)
3. Merge the Phase 1 pull request. Render deploys automatically.
4. Watch the deploy logs for `API listening`, then check `/api/health`, log in as a student and as the admin on the live site, and open the admin dashboard.
5. If anything fails: roll back as described above and restore the old settings (Root Directory `backend`, its previous build/start commands).

## One-time: releasing Phase 2 (accounts and sessions)

Phase 2 replaces token logins with session cookies and introduces account types. Everyone has to log in once more afterwards.

1. **Back up the database** (Atlas → cluster → Backup, or `mongodump`).
2. **Run the migration as a dry run** against production from a developer machine. It changes nothing; it prints how many accounts it would update and how many will be asked to complete their profile:
   `MONGODB_URI=<production URI> ADMIN_PASSWORD=<any 12+ chars> npm run migrate:001 --workspace @makershub/api`
3. If the numbers look right, run it again with `-- --apply`. It's safe to repeat, and it keeps the old `role` field, so the previous version keeps working if you need to roll back.
4. On Render, add `APP_URL=https://cmrit-makershub.vercel.app` (required now). Leave `REQUIRE_EMAIL_VERIFICATION` unset until email is confirmed working.
5. Merge the pull request. After both deploys finish, check:
   - registration and login work at `/login`;
   - `/admin/login` works, and the admin dashboard has a **Users** button;
   - an older account is sent to "Complete your profile" after logging in.

## One-time: releasing Phase 3 (bookings, tickets, inventory, notifications)

Phase 3 changes how bookings, tickets, inventory and notifications are stored. Migration 002 converts the existing data; run it as soon as the new API is live, because the previous API cannot read the new shapes and the new API shows unconverted records incompletely.

1. **Back up the database.**
2. **Dry run** from a developer machine (changes nothing). It lists every inventory item with the hourly price it will get, and how many bookings, tickets and notifications it will convert:
   `MONGODB_URI=<production URI> ADMIN_PASSWORD=<any 12+ chars> npm run migrate:002 --workspace @makershub/api`
3. Merge the pull request. As soon as the Render deploy is live, run the same command with `-- --apply`. It's safe to repeat.
4. In the admin area:
   - **Inventory**: check every item's price per hour (old flat fees became hourly prices). Add the 3D printers, laser cutters and rooms that used to be fixed pages, and anything members should be able to report (chairs, Wi-Fi, AC).
   - **Settings**: set the CMRIT discount and holidays. Sundays are closed by default.
5. Check:
   - a student can book a slot at `/book`, apply the offer and download the invoice;
   - the admin sees it under **Bookings**;
   - a ticket raised at `/report` shows up under **Tickets**;
   - the bell shows new notifications.

Old bookings stay visible as history (no time slot, not cancellable). The database must be a replica set for bookings (transactions). MongoDB Atlas always is.

## One-time: releasing Phase 3.4 (applications, startups, mentors, feed)

1. **Back up the database.**
2. **Dry run** migration 003 from a developer machine (changes nothing). It lists every older application, the stage it will get, and which will become startups:
   `MONGODB_URI=<production URI> ADMIN_PASSWORD=<any 12+ chars> npm run migrate:003 --workspace @makershub/api`
   Lines starting with `!` are startups that were incubated or published but sent without an account: they stay applications, with a note for the admin.
3. Merge the pull request. As soon as the Render deploy is live, run the same command with `-- --apply`. It's safe to repeat.
4. **AI summaries (optional but recommended):** on Render add `ANTHROPIC_API_KEY` (from the Anthropic Console). `AI_MODEL` defaults to `claude-opus-5-5`. Without a key everything works and the admin sees "AI summaries are not switched on".
5. In the admin area:
   - **Mentors:** add the faculty who will mentor, with their CMRIT email (they answer requests from the account with that email).
   - **Startups:** startups that were published before need a pitch video; ask their founders to add one from "On the feed".
6. Check:
   - a student can apply at `/apply`, and the admin sees it under **Applications** (with an AI summary if the key is set);
   - Incubate creates the startup and the founder sees "Startup dashboard" in their menu;
   - an approved startup appears on `/startups/feed` (the "Our Startups" button on the home page).

Videos use Cloudinary storage and bandwidth. Keep an eye on usage in the Cloudinary console once the feed is live.

## One-time: releasing Phase 3.5 (events, resources, MSME partners, admin overview)

1. **Back up the database.**
2. **Dry run** migration 004 (changes nothing). It lists every event with its new start time (events whose free-text date can't be read become drafts), every MSME record and what it becomes, and the five faculty startups it will add to the feed:
   `MONGODB_URI=<production URI> ADMIN_PASSWORD=<any 12+ chars> npm run migrate:004 --workspace @makershub/api`
3. Merge the pull request. As soon as the Render deploy is live, run the same command with `-- --apply`. It's safe to repeat. Until it has run, onboarding a new MSME partner can fail (an index from the older MSME model is removed by the migration).
4. In the admin area:
   - **Events:** check every event's dates (open drafts and fix their dates), add posters and Google Form links, and archive old events.
   - **Startups:** the five faculty startups are on the feed with their founders' names. Invite each founder from the startup's **Team** tab (role "Founder") so they get the dashboard, and hide the junk "sad" student entry from the old system if it shows up.
   - **Resources:** write the first few resources (schemes, templates, guides).
5. Check:
   - the home page shows events soonest first, and an event opens its own page with the registration button;
   - `/msme/connect` sends a request that appears under **Admin → MSME partners**, and onboarding sends the invitation email (needs SMTP);
   - `/startups/feed` shows the faculty startups.

## One-time: releasing Phase 4 (recommendation engine)

1. **Back up the database.**
2. **Dry run** migration 005 (changes nothing). It lists the items it will mark as rooms (guessed from names like "room", "hall", "lab"), and counts the equipment and tickets that get a guessed type:
   `MONGODB_URI=<production URI> ADMIN_PASSWORD=<any 12+ chars> npm run migrate:005 --workspace @makershub/api`
3. Merge the pull request. As soon as the Render deploy is live, run the same command with `-- --apply`. It's safe to repeat.
4. In the admin area:
   - **Inventory:** open every room and set its **seats** and **floor** (rooms without seats are never suggested as a place to move to). Check that rooms are marked as rooms and equipment has the right type. Put projectors, screens and other equipment **inside** their rooms ("Sits inside").
   - **Settings → Repair time estimates:** check the typical repair time for each kind of fault (working hours). The engine starts from these and learns from resolved tickets.
5. Check:
   - booking a room asks what it's for and how many people;
   - reporting a fault on a room's equipment, for a booking that needs it, shows a recommendation on the ticket page and under **Admin → Decisions**;
   - accepting a move moves the booking and notifies the member.

### Later: training the repair-time model on the MakerSpace's tickets

Once there are a couple of hundred resolved tickets:
1. `npm run export:repair-history --workspace @makershub/api -- repair-history.csv` (against production, read-only).
2. In `research/recommendation-engine` (Python 3.12 environment from its README): `python scripts/export_makershub_model.py repair-history.csv ../../apps/api/models/repair-time.json`. It reports the 90% interval's coverage on the newest quarter of tickets.
3. Commit `apps/api/models/repair-time.json` and deploy. The engine uses it when it was trained on at least 200 resolved tickets (otherwise it keeps the learned estimates). The recommendation cards show "Trained repair-time model".

### Turning on email verification

1. On Render, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` for the platform's mailbox. For Gmail or Google Workspace, use an **app password**, not the account password.
2. Register a test account and confirm the verification email arrives, and that its link opens `/verify-email` and verifies the account.
3. Set `REQUIRE_EMAIL_VERIFICATION=true`. New accounts must then verify before logging in. Existing unverified accounts can use "Resend the verification link" from the login page.

## Secret rotation

Rotate a secret immediately if it might have been exposed (committed, pasted in chat, shared on screen), and whenever someone with access leaves.

| Secret | Where to rotate | Effect |
| --- | --- | --- |
| Database password | Atlas → Security → Database Access → edit user → new password; update `MONGODB_URI` on Render | The API reconnects on restart |
| `ADMIN_PASSWORD` | Update on Render | The stored admin hash re-syncs at the next admin login |
| Cloudinary key | Cloudinary → Settings → API Keys → generate; update on Render; then delete the old key | None |
| SMTP password | Your mail provider; update on Render | None |

Saving environment changes on Render redeploys the service. Change everything in one save to cause a single restart.
