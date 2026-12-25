# Deployment

## Where things run

| Part | Host | Deploys from | Config in repo |
| --- | --- | --- | --- |
| Web app | Vercel: `cmrit-makershub.vercel.app` | `main` (production); other branches get preview URLs | `vercel.json` |
| API | Render (free tier): `cmrit-makershub.onrender.com` | `main` | `render.yaml` (reference) |
| Database | MongoDB Atlas: cluster `cluster0`, database `cmrit-makerspace` | n/a | n/a |
| Files | Cloudinary | n/a | n/a |
| Email | SMTP (password-reset codes) | n/a | n/a |

Pushing to `main` deploys both apps, so everything reaches `main` through a reviewed pull request with green CI.

The free Render instance sleeps after inactivity, so the first request after a quiet period takes about 25 seconds. Fixing this is planned for Phase 4 (an always-on instance or an uptime ping).

## Web app (Vercel)

`vercel.json` makes Vercel install the whole workspace (`npm ci`), build the web workspace (`npm run build:web`) and serve `apps/web/dist`, with every path rewritten to `index.html` so refreshing a deep link works.

The project's **Root Directory stays the repository root**; `vercel.json` overrides the build settings.

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://cmrit-makershub.onrender.com/api` (baked in at build time) |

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
| `NODE_ENV` | yes | `production` on Render. Enables rate limiting and the CORS allow-list. |
| `MONGODB_URI` | yes | Atlas connection string |
| `JWT_SECRET` | yes | 32+ characters; `openssl rand -base64 48` |
| `ADMIN_PASSWORD` | yes | 12+ characters; the published old default is rejected |
| `ADMIN_USERNAME`, `ADMIN_EMAIL` | no | Default `admin` / `admin@cmrit.ac.in` |
| `CORS_ORIGINS` | in production | Comma-separated, e.g. `https://cmrit-makershub.vercel.app` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Uploads return an error until all three are set |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | for email | `EMAIL_USER` / `EMAIL_PASS` / `EMAIL_FROM` are still accepted |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | no | Defaults: 15 minutes, 300 requests, 30 failed auth attempts |
| `DNS_SERVERS` | no | e.g. `8.8.8.8,1.1.1.1`. The old backend hard-coded these; only set it if the database host does not resolve. |
| `LOG_LEVEL` | no | Default `info` in production |

## Releasing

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
2. In Render → **Environment**, confirm the required variables above are set. `ADMIN_PASSWORD`, a strong `JWT_SECRET` and `CORS_ORIGINS` are now mandatory.
3. Merge the Phase 1 pull request. Render deploys automatically.
4. Watch the deploy logs for `API listening`, then check `/api/health`, log in as a student and as the admin on the live site, and open the admin dashboard.
5. If anything fails: roll back as described above and restore the old settings (Root Directory `backend`, its previous build/start commands).

## Secret rotation

Rotate a secret immediately if it might have been exposed (committed, pasted in chat, shared on screen), and whenever someone with access leaves.

| Secret | Where to rotate | Effect |
| --- | --- | --- |
| Database password | Atlas → Security → Database Access → edit user → new password; update `MONGODB_URI` on Render | The API reconnects on restart |
| `JWT_SECRET` | Generate a new value; update on Render | Everyone is logged out once |
| `ADMIN_PASSWORD` | Update on Render | The stored admin hash re-syncs at the next admin login |
| Cloudinary key | Cloudinary → Settings → API Keys → generate; update on Render; then delete the old key | None |
| SMTP password | Your mail provider; update on Render | None |

Saving environment changes on Render redeploys the service. Change everything in one save to cause a single restart.
