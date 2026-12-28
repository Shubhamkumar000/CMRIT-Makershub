# 9. Incubation: applications, startups, mentors and the public feed

Date: 2026-12-26 · Status: accepted

## Context

The incubation centre needs more than an application form. A startup applies, gets reviewed (with an AI summary to save the reviewer time), meets the team, and if incubated runs inside the centre for months: team, mentors from CMRIT, weekly and monthly progress, meetings with notes, a budget record, messages with the centre, and a public showcase. Previously one document type (the application) held the form, the review and the public profile, and none of the rest existed.

## Decision

**Two records: Application and Startup.** An application is a request (weeks). A startup is created when the admin clicks *Incubate* (months or years); its public profile starts from the application's answers. The application stays as the record of how the startup got in. Ideas and running companies become the same kind of startup.

**One form definition** (`packages/shared/src/application-forms.ts`) describes both forms as data. The web renders the wizard from it and the API validates answers with it, so required fields, lengths and options are defined once. Name, email and phone come from the account. Applying needs an account; one active application per person; the applicant can edit until review starts and withdraw until a decision.

**Stages:** submitted → in review (when the admin first opens it) → meeting scheduled → incubated, or on hold / not selected at any time, or withdrawn by the applicant. Messages to the applicant and internal notes are separate fields, so internal notes never reach the applicant.

**AI summary.** On submission a job is queued in MongoDB (`jobs` collection) and run in the background by the API process (Render's free plan sleeps, so there is no separate worker; jobs run straight after queueing, every 10 seconds while awake, and when a pending result is looked at). The model (Claude, behind a small provider interface; `ANTHROPIC_API_KEY`, `AI_MODEL`) returns a fixed JSON structure: one line, sections, strengths, gaps, interview questions and Low/Medium/High signals with reasons. **It never accepts or rejects.** Every point cites the answer keys it is based on, and the admin page highlights those answers. Personal fields (college, profile links) and contact details are never sent; the form says answers are summarised by AI. A result stores the model, prompt version and a fingerprint of the input, so a summary of older answers is never shown as current. Without a key the platform works and says summaries are off.

**Access is by relationship, checked on the server:** team membership (founder, co-founder, member) gives the startup dashboard; an accepted mentorship gives a mentor read access plus meetings, progress comments and mentor-related actions (not budget or messages); the admin sees everything. Anyone else gets 404. The founder manages the team; invites go to an email address and are accepted by whoever logs in with it (after email verification once that is switched on).

**Mentors** are listed by the admin and shown only to incubated teams. Suggestions come from the AI (one call over the whole mentor list, which is small; no vector database), with a word-matching fallback that works without AI. Requests go by email and in-app notification; the mentor accepts from their own account (matched by email). Capacity per mentor is enforced; a startup can have at most three requests waiting.

**Meetings** are one record type for application reviews and startup meetings. Whoever schedules it picks participants from the people connected to the startup, pastes the Meet/Zoom link and *Send* notifies and emails everyone; changing it sends again. Notes are shared with the participants and the admin, each tagged with the writer's role.

**Feed.** A startup's first appearance needs admin approval (pitch video as the first slide, tagline and a short "about" are required to send it); later edits go live straight away, and the admin can hide it at any time. Only incubating and alumni startups appear. The order puts startups changed in the last 14 days first, then the rest shuffled by a daily seed; the cursor carries the seed so pages don't repeat. Videos go straight from the browser to Cloudinary with a signature from the API (only for the startup's team), are re-encoded on delivery, and play muted only while on screen. "Say something to the founder" needs a login (the visitor returns to the same startup with the form open) and is limited to one message per startup per day and ten per day overall. The founder tag ("Student · CMRIT", "Faculty · CMRIT", or the institution) comes from the account, never typed.

**Lifecycle:** incubating → graduated (alumni, stays on the feed) or discontinued (off the feed, dashboard read-only). The founder can ask to discontinue; the admin decides.

## Consequences

- The older `StartupApplication` documents are converted in place by migration 003; startups that were incubated or published get a Startup record when there is an account to own it.
- Weekly-update reminders are shown in the dashboard and the admin's "update overdue" filter rather than sent on a schedule (no always-on scheduler on the free plan).
- Messages between a startup and the centre are a notes-style thread refreshed every 20 seconds, not live chat; it can become live later without changing how messages are stored.
- Video storage and bandwidth count against the Cloudinary plan; videos are capped at 2 minutes and 100 MB in the browser.
