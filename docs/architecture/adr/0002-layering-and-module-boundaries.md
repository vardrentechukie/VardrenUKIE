# ADR 0002. Layering, module boundaries and an action registry

Status: Proposed, 15 December 2026.

## Context
Route handlers dispatch string actions into large files that mix validation, permission checks, data access, side effects and audit. Checks are correct but scattered, so a new action can ship without one (risk S-03).

## Decision
1. Layers: `apps` (UI and route adapters) → `modules` (use cases per domain) → `packages` (platform: db, auth, permissions, validation, audit, notifications, storage, jobs, records, domain, ui).
2. Every server action is registered once:
   ```ts
   defineAction({
     name: "hr.leave.approve",
     input: LeaveApproveSchema,          // @vardren/validation
     requires: ["hr.manage"],            // @vardren/permissions
     scope: "tenant",                    // runs inside withTenant(orgId)
     audit: "Leave approved",
     handler: async (ctx, input) => { … }
   })
   ```
   The dispatcher parses input, checks capability, opens the tenant transaction, runs the handler and writes audit. Handlers never build their own database client.
3. Modules expose only `index.ts`. Lint (`eslint-plugin-boundaries` or `dependency-cruiser`) forbids deep imports across modules and I/O imports in `packages/domain`.
4. The client API (`services/api`) is generated from or typed by the registry so client and server cannot drift.

## Consequences
- A test can enumerate every action and assert it has a policy and a two-tenant test.
- Existing actions keep their names, so the browser does not change while handlers move.
