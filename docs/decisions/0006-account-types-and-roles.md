# 0006: Account types and roles

**Status:** accepted (Phase 2, December 2026), following the product owner's decisions

## Context

Accounts had a single `role` (`student`, `msme` or `admin`). Anyone could register as a "student" with any email. Onboarding an MSME *replaced* the student role, and faculty and outsiders couldn't be told apart.

## Decision

- **Account type** (exactly one) says who the person is:
  - `student`: `@cmrit.ac.in` email; gives a USN.
  - `faculty`: `@cmrit.ac.in` email; gives a department and HOD name.
  - `visitor` ("Others"): any email; gives institution, place and purpose.
  - `admin`: the single system account configured through environment variables.
- **Roles** (any number) say what someone can additionally do. Today that's only `msme`. An account keeps its type and gains roles, so a student can also be an MSME owner.
- Students are trusted on their type and USN: there is no format check, and the college email proves CMRIT membership. Faculty give their HOD's name for cross-checking.
- Accounts from before this change have no type until the user picks one ("Complete your profile"). Migration `001-account-types` and a login-time upgrade carry over admin and MSME status.

## Consequences

- Permissions check either the type (`requireMember`, `requireAdmin`) or a role (MSME ownership); they no longer compare a single string.
- Pricing can use the account type (planned in Phase 3.3).
- New roles (for example a mentor or lab-staff role) can be added without changing account types.
