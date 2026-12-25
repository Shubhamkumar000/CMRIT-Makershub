# Known issues

The problems we know about that are not fixed yet, grouped by the roadmap phase that fixes them. In the code they are marked `KNOWN BUG` or `KNOWN ISSUE` with the same phase number. Remove an entry when its fix merges.

## Waiting on configuration

- **Email delivery in production is unconfirmed.** Until SMTP is set up on Render and tested ([deployment.md](deployment.md#turning-on-email-verification)):
  - accounts stay unverified;
  - "Forgot password?" sends nothing, so a user who forgets their password can't recover it;
  - password changes from the profile use the current password instead of an emailed code.
- The single admin account's credentials live in Render environment variables. Adding more admins means extending the configuration (a deliberate decision for now).

## Phase 3: module fixes

### 3.4 Startup and idea applications
- File uploads on the application form use an admin-only endpoint, so they always fail for applicants.
- Application ids use a random 5-digit suffix; a collision fails the submission.
- Anonymous applicants can never see their application status.
- The form data is stored without server-side validation. Admins are not notified of new applications.

### 3.5 Events
- Dates and times are free text, so events sort alphabetically ("Oct" before "Sep") and past events are never hidden.

### 3.6 Resources
- With both a search term and a category, the list shows results matching *either* instead of *both*.

### 3.7 MSME
- The status flow and what owners may edit after submission need confirming.

### Web app, across modules
- Startups, events, resources and MSME are still managed on the older admin dashboard (`AdminDashboard.tsx`, about 2,000 lines, unpaginated). They move to their own admin pages with their phases.
- 160 lint warnings, all in those older pages: `any` types and missing hook dependencies. `no-explicit-any` becomes an error once every module is typed.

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
