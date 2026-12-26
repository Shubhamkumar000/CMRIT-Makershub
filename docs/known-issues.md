# Known issues

The problems we know about that are not fixed yet, grouped by the roadmap phase that fixes them. In the code they are marked `KNOWN BUG` or `KNOWN ISSUE` with the same phase number. Remove an entry when its fix merges.

## Waiting on configuration

- **Email delivery in production is unconfirmed.** Until SMTP is set up on Render and tested ([deployment.md](deployment.md#turning-on-email-verification)):
  - accounts stay unverified;
  - "Forgot password?" sends nothing, so a user who forgets their password can't recover it;
  - password changes from the profile use the current password instead of an emailed code.
- The single admin account's credentials live in Render environment variables. Adding more admins means extending the configuration (a deliberate decision for now).

## Phase 3: module fixes

### Web app, across modules
- 2 lint warnings remain (fast-refresh exports in two older files). `no-explicit-any` can now become an error.

### MSME partners (decisions to revisit)
- One account runs each business dashboard (the invited contact). A business that wants several people on its dashboard needs a "team" feature like startups have.
- The public "Connect your business" form is protected by a hidden field, 5 requests per IP an hour (`PUBLIC_FORM_RATE_LIMIT_MAX`), one request per email a day and one open request per Udyam number. If spam still gets through, add a CAPTCHA.
- Two requests for the same Udyam number sent at the same instant can both be listed. Onboarding checks again, so the second can only be declined: a business is never created twice.
- A business carried over from the older system with an account keeps that account: onboarding it sends a "log in" welcome, not a set-up link.
- The Udyam number's format is checked; whether it really exists is not (the Udyam portal has no public lookup API).

### Startups (decisions to revisit)
- Video size and length are checked in the browser only (signed uploads go straight to Cloudinary). A Cloudinary upload preset with limits would enforce them server-side.
- Two team members editing the feed profile at the same time: the last save wins.
- Weekly and monthly update reminders appear in the dashboard; nothing is sent on a schedule (no always-on worker on the free plan).
- The connect-request limits (one per startup a day, ten a day) are checked before saving, so many requests sent at the same instant can exceed them slightly.
- If an AI job fails for the last time just as newer answers are queued, the newer summary can show "failed" until "Write again" is clicked.
- Invites and mentor requests are matched to accounts by email. Until email verification is switched on, the email on an account is trusted.

### Bookings (decisions to revisit)
- Opening hours, breaks and slot length are code constants (`packages/shared/src/schedule.ts`). Closed weekdays and holidays are already admin settings.
- A slot can't be booked once it has started, even for walk-ins.

## Phase 4: production readiness

- The Render free tier sleeps: the first request after a quiet period takes about 25 seconds.
- The web bundle is about 1 MB in a single file (no code splitting), and several images are 500 KB+.
- Below 1440 px wide, the navbar uses the compact (hamburger) menu, because the full menu doesn't fit; a redesign could show more at mid widths.
- No error tracking, uptime monitoring or tested database backups yet.
- Dependency advisories accepted until the frontend upgrade (React 18 → 19, Router 6 → 7, Vite 6 → 7+, Vitest 3 → 5): see [security.md](security.md#accepted-dependency-advisories).
- Cleanup migration: remove the deprecated `role` and `branch` user fields once Phase 2 has been live for a while.
