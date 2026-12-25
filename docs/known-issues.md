# Known issues

The problems we know about that are not fixed yet, grouped by the roadmap phase that fixes them. In the code they are marked `KNOWN BUG` or `KNOWN ISSUE` with the same phase number. Remove an entry when its fix merges.

## Phase 2: login, accounts and permissions

- A single shared admin account (credentials in environment variables), so the review history cannot say which person did what.
- JWTs are stored in `localStorage` and last 7 days, with no way to revoke one session.
- The web app decides whether someone is an admin from a `localStorage` flag; the API still enforces access on every request.
- `useAuth` keeps separate state in every component that uses it: repeated `/auth/profile` calls, and logging out in one place does not update another.
- No email verification. CMRIT student status is self-declared (any USN and branch).
- Rate limiting is active only when `NODE_ENV=production`.

## Phase 3: module fixes

### 3.1 Notifications
- The model requires a `ticketId` and allows only ticket types, so MSME and support-request notifications are silently dropped.

### 3.2 Tickets
- Moving a ticket to **in-progress** saves it, then responds with an error (the notification type is not allowed).
- The equipment list is hard-coded in the web app instead of coming from inventory. There are no comments/replies and no ticket history.

### 3.3 Bookings and inventory
- The fee and the CMRIT discount are taken from the browser as submitted.
- "Booking date" is the day the form was submitted, not the date of use. There are no slots, clash checks or approvals.
- Booked hardware units are never returned to stock. The stock is reduced before the booking is created, so a failed booking loses a unit.
- Students see every booking as "Pending": the web app expects different status names than the API uses.
- The admin "Clear Bookings" button only clears the screen; the bookings come back on the next refresh.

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
- The status flow and what owners may edit after submission need confirming (owners can no longer change their own status: fixed in Phase 0).

### Web app, across modules
- `AdminDashboard.tsx` is a 2,300-line component that re-fetches every collection, unpaginated, every 15 seconds, whichever tab is open.
- 177 lint warnings: `any` types and missing hook dependencies in pages. `no-explicit-any` becomes an error once every module is typed.
- The invoice PDF code is duplicated in three places.

## Phase 4: production readiness

- The Render free tier sleeps: the first request after a quiet period takes about 25 seconds.
- The web bundle is about 1 MB in a single file (no code splitting), and several images are 500 KB+.
- No error tracking, uptime monitoring or tested database backups yet.
- Dependency advisories accepted until the frontend upgrade (React 18 → 19, Router 6 → 7, Vite 6 → 7+, Vitest 3 → 5): see [security.md](security.md#accepted-dependency-advisories).
