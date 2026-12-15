# ADR 0001. Incremental modular monorepo with pnpm and Turborepo

Status: Proposed, 15 December 2026.

## Context
Vardren is one Next.js app with business logic concentrated in a few large server files. The brief asks for a modular platform with several surfaces (company portal, officer PWA, client portal, careers portal, internal admin, background worker) sharing auth, permissions, data access and UI, and explicitly rules out a rewrite and microservices for appearance.

## Decision
- Use **pnpm workspaces + Turborepo** in this repository. Layout `apps/`, `modules/`, `packages/` (see migration plan 5.1).
- Migrate with the **strangler pattern**: move the existing app unchanged into `apps/web`, then extract packages one at a time behind the same API contracts.
- **One deployable web app** for the company portal and officer views (they share almost every screen today), plus **one worker**. Client portal, careers and admin become separate Next.js apps only when they are built or split (Phase 5), sharing packages, the database and auth.
- **No microservices.** Modules are packages, called in-process.

## Options considered
| Option | Why not chosen |
| --- | --- |
| Stay a single package, organise folders | No enforced boundaries; cannot share code with worker and new surfaces cleanly |
| Nx | Capable but heavier; Turborepo is enough for task caching and pipelines here |
| npm workspaces | Works, but pnpm's strict dependency resolution catches undeclared dependencies between packages |
| Rewrite into a new repo | Loses working features and history; high risk |
| Microservices per module | Network boundaries, distributed transactions and ops cost with no current scaling need |

## Consequences
- Railway build and start commands change once (Phase 2). Lockfile changes from npm to pnpm.
- CI can run only affected packages through Turborepo's graph.
- Contributors must respect package boundaries; lint enforces them (ADR 0002).
