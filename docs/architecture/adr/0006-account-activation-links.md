# ADR 0006. Activation links instead of emailed temporary passwords

Status: Proposed, 15 December 2026. Needs Kyle's agreement.

## Context
PR 9 emails a 72-hour temporary password and forces a change at first sign-in. The password sits in mailboxes and mail logs, and when email fails it is shown to HR (risks S-07, S-08).

## Decision
- "Create user account" and "Reset password" create a single-use activation token (32 random bytes, stored as SHA-256, 72-hour expiry, bound to user and organisation) and email a link to `/activate`.
- The page asks the employee to choose a password (and, if the company requires it, enrol an authenticator). Using the link consumes the token, sets the password, signs out other sessions and writes audit.
- Reset revokes any earlier unused token. HR never sees a password or token. If email fails, HR sees "not delivered" and can resend.
- The existing `vardren_temp_passwords` gate stays for accounts created before the change until they are used or expire.

## Consequences
- Removes the only place Vardren handles a plaintext password outside the sign-in form.
- Needs the notification outbox (Phase 4) for reliable resend; can ship earlier with inline sending.
