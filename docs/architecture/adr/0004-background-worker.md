# ADR 0004. Dedicated background worker on a Postgres job queue

Status: Proposed, 15 December 2026. Needs Kyle's agreement (adds a Railway service).

## Context
The lone-worker sweep runs in the web process; email and push are sent inline with no retry; reminders (licence expiry, missed patrols) and media redaction need scheduled or long-running work.

## Decision
- New app `apps/worker`, deployed as a second Railway service from the same repository.
- Queue: **pg-boss** on the existing Postgres. It provides retries with backoff, cron schedules, singleton keys for idempotency, dead-letter queues and job retention without adding Redis.
- `packages/jobs` defines each job with a Zod payload schema, an idempotency key rule and a retry policy. Business code enqueues inside its own transaction (outbox pattern), so a job exists if and only if the change committed.
- Failure monitoring: failed and dead-lettered jobs are listed in the platform console; the worker writes a heartbeat row every minute and the health check alerts if it is stale.

## Options considered
| Option | Why not chosen |
| --- | --- |
| Graphile Worker | Also a good Postgres queue; pg-boss chosen for built-in cron and dead-letter support. Either would satisfy the requirements. |
| BullMQ + Redis | Adds Redis to operate and back up |
| Hosted (Trigger.dev, Inngest) | External dependency holding tenant data; extra data-processing agreements |
| Keep `setInterval` and `pg_cron` | No retries, no visibility, tied to web uptime |

## Consequences
- One more Railway service to pay for and monitor.
- `pg_cron` jobs can stay or move; decided after the production drift check.

Sources: [pg-boss](https://github.com/timgit/pg-boss), [Graphile Worker](https://worker.graphile.org/).
