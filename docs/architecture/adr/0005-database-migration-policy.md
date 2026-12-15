# ADR 0005. Database migration policy

Status: Proposed, 15 December 2026.

## Decision
1. All schema lives in `supabase/migrations`, timestamped, never edited after it reaches production. No runtime DDL in the app (after Phase 1, step 1.8).
2. **Expand and contract.** Add new structures, backfill, switch code, and only remove old structures in a later release once nothing reads them. Never drop or rewrite customer data in the same release as the code that stops using it.
3. Every migration has a `down` file in `supabase/migrations-down/` (kept outside `supabase/migrations` so the Supabase CLI never runs them) with the same timestamp, or a written forward-fix plan in the PR when a true reverse is unsafe (for example after data has been written in the new shape).
4. Data migrations copy, they do not move: the source rows stay until a later contract migration, and every copy is idempotent (`on conflict do nothing` or keyed by a legacy reference).
5. CI applies the full history to an empty database and runs the isolation tests. Before production, the migration is applied to a copy of the production schema.
6. **Production is never reset.** `supabase db reset` and similar are forbidden against any shared project. Production migrations are applied by Kyle from SQL files until a staging project and deploy pipeline are agreed.
7. The Opero project (`evvohjojhiskocopejhv`) is not touched without Kyle's explicit go-ahead.
