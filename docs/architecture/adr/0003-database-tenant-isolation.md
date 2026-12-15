# ADR 0003. Database-level tenant isolation with RLS and a non-bypass role

Status: Proposed, 15 December 2026. Needs Kyle's agreement.

## Context
All request traffic uses the Supabase service-role key, which bypasses RLS. Tenant isolation therefore rests entirely on application filters (risk S-01). Better Auth replaced Supabase Auth, so `auth.uid()`-based policies cannot be used.

## Decision
1. Create a Postgres role `vardren_app` (`nologin`, no `bypassrls`) with only the table privileges the app needs. The connecting user is granted `vardren_app` and switches to it per transaction.
2. `@vardren/db` exposes `withTenant(organizationId, fn)`, which opens a transaction and runs `set local role vardren_app; select set_config('app.organization_id', $1, true)`. All request-path queries run inside it.
3. Each tenant table gets policies `using (organization_id = current_setting('app.organization_id', true)::uuid)` and the same `with check`. Tables keyed indirectly (for example chat children) already carry `organization_id` after `20261214020000`.
4. Finer rules (site scoping, self-service, sensitivity) stay in the permission layer; RLS is the hard tenant wall underneath it.
5. The service role remains for migrations and for worker jobs that are deliberately cross-tenant (for example the safety sweep), which must then set the tenant per item before writing.
6. Roll out one table group per migration, with a feature flag to send that group's handlers back to the service-role path.

## Options considered
| Option | Why not chosen |
| --- | --- |
| Keep app-level filters only, add more static tests | Leaves one missed filter away from a cross-tenant breach |
| Supabase Auth JWTs with `auth.uid()` | Would reintroduce Supabase Auth alongside Better Auth |
| Schema or database per tenant | Heavy operations, migrations per tenant, poor fit for a small team |
| Custom JWT minted per request for PostgREST | Possible, but keeps two data paths; a direct pooled connection is simpler and allows real transactions |

## Consequences
- Requires the Supabase session pooler (transaction-scoped `set local` works on session or transaction mode only inside an explicit transaction; all tenant work runs in one).
- Every query is slightly more expensive (policy check); acceptable at current scale.
- Integration tests must run as `vardren_app` to prove the wall holds.
