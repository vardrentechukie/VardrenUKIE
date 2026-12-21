# Managed onboarding

Vardren is a managed B2B service. Nobody registers themselves or creates a company.

- **Companies** are created only by Vardren platform administrators (`platform.createCompany`, `/admin`).
- **Accounts** are created only from an invitation (single use, expiring, revocable) or by HR for an existing employee.
- **Sign-up is closed in three places**, all from `src/lib/local-auth/registration.ts`:
  1. `src/app/api/auth/[...all]/route.ts` refuses `/api/auth/sign-up*` before authentication starts.
  2. The Better Auth `before` hook refuses any sign-up that arrived over HTTP.
  3. `session.createOrganization` in `src/server/workspace.ts` returns 403.
- The invitation page calls `/api/invitations` with `activate`, which checks the invitation, rate limits, then calls `auth.api.signUpEmail` from the server. That server-side call is the only path that creates an account.

Existing users and companies are untouched: no migration, no data change.

## Stages
1. Close registration (this change).
2. Create company wizard and emailed owner invitation.
3. Owner activation, resumable onboarding, employee invitations and CSV import.
4. Branded emails, role hierarchy, archive and scheduled termination.
