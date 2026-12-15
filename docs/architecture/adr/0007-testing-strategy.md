# ADR 0007. Testing strategy

Status: Proposed, 15 December 2026.

## Decision
| Level | Tool | Scope | Runs |
| --- | --- | --- | --- |
| Unit | `node:test` (kept, 37 files today) | `packages/domain`, validation, permission rules | Every PR |
| Integration | `node:test` + disposable Postgres with all migrations | Every registered action through the dispatcher, as `vardren_app` | Every PR |
| Multi-tenant security | same harness | For each action family: company B cannot read, list, search, update, transition, export or download company A's data; IDs from another tenant return 404 | Every PR, required |
| SQL regression | existing `tests/*.sql` run by a script | DB rules (locking, history, legal hold) | Every PR |
| End-to-end | Playwright (Chromium) | Critical journeys per surface: sign-in with MFA, create employee and account, roster and clock-in, incident to statement to evidence, chat, client link | Every PR to `main` (Phase 5) |
| Environment-dependent | redaction tests | Only in the worker image job | Worker PRs |

Rules: tests use fixtures created inside the test, never production data; a feature is only "Complete" in the matrix when its integration tests exist.
