# 10. Events, resources and MSME partners

Date: 2026-12-26 · Status: accepted

## Context

Events, resources and MSME support were managed from one old admin dashboard. Events had free-text dates, so they sorted alphabetically and never left the home page. MSME onboarding required a student-style login before a business could even ask for help, and there was no real flow after that.

## Decision

**Events** have real start and end times and two levels of detail: the card (name, type, poster, dates, venue, one-line summary) and the event's own page (long description with simple formatting, prizes, who can take part, team size, contact, more photos). Registration is an external Google Form for now, with an optional deadline after which the button reads "Registration closed". The admin saves drafts, publishes, edits at any time (for example a "Winners announced" poster and a Results section), and **archives** instead of deleting. Published events stay on the home page, soonest first and then the ones that have ended, until archived.

**Resources** are public articles (no login, no restrictions): title, summary, category, body with simple formatting, cover image, downloadable file, link and video (YouTube plays inline). The admin publishes, takes down (back to draft) or deletes them. Search and category narrow the list together.

**MSME partners** follow the flow the incubation centre wanted:
1. Anyone fills in **Connect your business**, no account needed. The fields follow the Udyam certificate (registration number in its official format, organisation type, Micro/Small/Medium by the limits revised on 1 April 2025, main activity, industry, year, employees, turnover band, optional GSTIN and website) plus contact details and the support wanted. Spam protection: a hidden field, one request per email a day, one open request per Udyam number.
2. The admin reviews it, marks it "in discussion", then **onboards** or declines (optionally emailing a reason). Onboarding creates the business and emails a warm invitation with a **one-time link** (14 days; only its hash is stored).
3. The link sets a password and creates the account (verified, since the link proves the email), or, if an account already uses that email, asks them to log in with it and accept. From then on they use the normal Login; the menu shows **Business dashboard**.
4. The business dashboard has **support requests** ("resources needed"), which the admin approves and closes with what was provided (listed under **Resources used**), **meetings** with links and shared notes, **messages** with the centre, and the business details (the name, Udyam number and email are changed by the admin).

**Admin overview.** The admin area opens on a page that counts what needs attention across every module (new applications, feed approvals, unread messages, MSME requests, support requests, open tickets, overdue updates, event drafts) with today's and tomorrow's meetings. The menu is a grouped sidebar: Incubation, Community, Lab, Platform. The old admin dashboard is removed.

**Startups added by the admin.** Startups that were at the centre before the platform can be added directly, with their founders listed by name (and tagged "Faculty · CMRIT", "Student · CMRIT" or their institution) until a founder joins through an invitation. Migration 004 adds the five faculty startups the old Faculty Startups page had written into its code. Startups with no photos yet get a branded cover on the feed.

## Consequences

- Migration 004 converts events, MSME records and support requests; MSME records still under review become requests to connect, active ones become partners owned by the account that created them.
- A business dashboard has one owner account for now.
