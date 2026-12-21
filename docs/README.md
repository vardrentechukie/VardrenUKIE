# Vardren documentation

Start with the [root README](../README.md) for setup, then use this index. "Status" says how far to trust a page: **Current** pages are kept up to date, **Living** pages are updated as work lands, **Historical** pages record a point in time and may be out of date (the code is the source of truth).

## Set up and run

| Page | What it covers | Status |
| --- | --- | --- |
| [configuration.md](configuration.md) | Environment variables and Railway deployment summary. | Current |
| [deploy-railway.md](deploy-railway.md) | Step-by-step Railway and Supabase checklist. | Current |
| [development-environment.md](development-environment.md) | Disposable local database with synthetic data, screenshots. | Current |
| [testing.md](testing.md) | Every test command, what CI runs, how to add a test. | Current |

## Architecture and decisions

| Page | What it covers | Status |
| --- | --- | --- |
| [architecture/README.md](architecture/README.md) | Phase 0 audit summary and plan. | Living |
| [architecture/folder-map.md](architecture/folder-map.md) | Where code lives and which layer may call which. | Current |
| [architecture/adr/](architecture/adr/README.md) | Decision records (monorepo, layering, tenant isolation, worker, migrations, activation links, testing). | Living |
| [architecture/01-repository-audit.md](architecture/01-repository-audit.md) to [05-migration-plan.md](architecture/05-migration-plan.md) | Audit, feature matrix, dependency map, security risk register, migration plan. | Living (written 15 Dec 2026) |
| [architecture/theo.md](architecture/theo.md), [theo-go-live.md](architecture/theo-go-live.md) | Theo AI design and the checklist before it touches live data. | Living |
| [routing.md](routing.md) | Single-domain path routing and the route registry. | Current |

## Product areas

| Page | What it covers | Status |
| --- | --- | --- |
| [product-notes.md](product-notes.md) | Authentication, database and evidence, offline records, witness approvals, redaction, frontline workflows, administration, documents, communications. | Current |
| [payroll.md](payroll.md) | Pay runs, export templates, payslips and what Vardren does not calculate. | Living |
| [branding.md](branding.md) | Brand source of truth in code. | Current |
| [navigation-audit.md](navigation-audit.md) | How duplicated sections were folded together and redirected. | Current |

## Programmes in progress

| Page | What it covers | Status |
| --- | --- | --- |
| [communications/audit-and-plan.md](communications/audit-and-plan.md), [progress.md](communications/progress.md) | Communications rebuild plan and phase tracker. | Living |
| [redesign/progress.md](redesign/progress.md) | UI redesign stage tracker. | Living |
| [ui-redesign.md](ui-redesign.md) | Navigation, Today and the Theo bubble (December 2026). | Historical |

## Audits, research and investigations

| Page | What it covers | Status |
| --- | --- | --- |
| [launch-audit.md](launch-audit.md) | What was unfinished against the ten product areas, 15 Dec 2026. | Historical |
| [messaging-rebuild.md](messaging-rebuild.md) | Design proposal for the messaging rebuild. | Historical |
| [pronto-research.md](pronto-research.md) | Competitor research on Motorola Pronto. | Historical |
| [security/2026-12-18-mobile-lock-screen.md](security/2026-12-18-mobile-lock-screen.md) | Mobile lock screen PIN investigation. | Historical |
| [architecture/sql/phase0-production-drift-check.sql](architecture/sql/phase0-production-drift-check.sql) | Read-only SQL for checking production against the migrations. | Current |

`docs/screenshots/` holds before and after captures from earlier design work; no page links to them.

## Writing documentation

- British English, plain sentences, dated where a page records a point in time.
- Never include secrets, customer data or real personal information.
- Put a decision in a new ADR rather than editing an accepted one.
- Add new pages to this index in the same pull request.
