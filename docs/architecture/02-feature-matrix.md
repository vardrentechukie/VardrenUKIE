# 2. Feature implementation matrix

How to read this. **State** uses these terms only:

- **Complete**: real server path, persisted, permission-checked, with domain-specific behaviour beyond plain record keeping. Still subject to the "Tested" column.
- **Partial**: real and persisted, but the workflow is generic record keeping (form, statuses, history) without the domain logic users would expect, or part of the flow is missing.
- **Mocked / placeholder**: the screen or action exists but does not do the real thing.
- **Duplicated**: two implementations of the same thing are live.
- **Missing**: not in the code base.

**Tested** means automated tests that run in `npm run test:*` today. "Rules" = pure domain functions are tested; "Server" = the server action and its permission checks are tested; "DB" = SQL regression file exists (not run automatically); "None" = no automated test. No area has end-to-end tests, and no area has runtime multi-tenant tests (only the static scan in `tests/tenant-isolation.test.mjs`).

Under the rule "do not claim functionality is complete unless implemented and tested", **nothing below should be described to customers as complete-and-tested until the Tested column says Server or better.**

## 2.1 Product areas

| Area | Capability | Where | State | Tested | Notes |
| --- | --- | --- | --- | --- | --- |
| **Workforce management** | Rostering, assign, conflict checks | `suite.ts` `workforce.roster/assign/conflicts` | Complete | None | Conflict and working-time logic has no tests |
| | Shifts, open shifts, templates, availability, swaps, overtime, coverage | suite collections | Partial | Config only | Generic records; no open-shift bidding, swap approval side effects or coverage calculation |
| | Labour costs | `workforce.costs` | Complete | None | |
| | Working-time exceptions | collection + company profile rules | Partial | Rules (onboarding limits) | Exceptions are recorded, not detected automatically |
| | Deputy import | `admin.previewDeputyRoster` | Partial | None | Read-only preview; no import |
| **Time and attendance** | Clock in/out (mobile) | `field-ops.ts` `attendance.*` | Complete | Rules (`attendance.test`) | Geofence helper exists, not enforced |
| | Timesheets from attendance | `timesheets.generate` | Complete | Rules | |
| | Payroll export | `payroll.export` | Complete | None | CSV export; Vardren is not a payroll engine |
| | Pay periods, rates, allowances, deductions, payslips | suite collections | Partial | Config only | Payslips are uploaded/typed records, not generated |
| **Human resources** | Employee record, private data, activation, link account | `employees.*` | Complete | None | `employee_private` separates sensitive fields |
| | Create sign-in account / reset password (temporary password) | `employee-accounts.ts` | Complete | Rules (`temp-password.test`) | Server flow untested; see risks S-07, S-08 |
| | Contracts, onboarding tasks, leave, absence, cases, performance, OH, benefits, policies, requests, offboarding | 13 suite collections | Partial | Config (`registers`, `suite-config`) | Leave balance is calculated (`hr.leaveBalance`); the rest is generic records with transitions |
| **Recruitment** | Vacancies, applicants, interviews, offers, talent pool | suite collections | Partial | Config only | Staff-side only |
| | Hire (offer to employee) | `recruitment.hire` | Complete | None | |
| | Careers portal (public job board, applications) | — | **Missing** | — | No public route; applicants are entered by staff |
| **Vetting** | Vetting records (BS7858-style), right to work | suite collections `vetting`, `right-to-work` | Partial | Config only | No five/ten-year history checklist, referee requests or document expiry automation |
| **Compliance** | SIA licences, qualifications, training, learning, competencies, inductions | 10 suite collections | Partial | Config only | Records and statuses only; no licence-expiry reminders (needs the worker) and no SIA register lookup |
| | Compliance matrix | `compliance.matrix` | Complete | None | |
| | Audit preparation view | suite view | Partial | None | |
| **Security operations** | Incidents | `incidents` + `operational.syncCollection` | Complete | Rules (insights) | Client builds JSON; server validates per type. Approval to close |
| | Daily occurrence book | `occurrences.*` | Complete | DB (`occurrence-log.sql`) | Append-only, site-scoped |
| | Pocket notebook | legacy JSON | Complete | None | Locked entries protected by DB rule |
| | Statements + witness approval links | `statements.*`, `statement-approval` function | Complete | DB (`security-access.sql`) partly | Legal wording flagged "legal review needed" in the app |
| | Medical / clinical reports | legacy JSON + `clinicalReports` | Complete | Rules (`access-matrix`) | Specialist; hidden unless enabled |
| | Evidence vault, hashing, custody, shares | `evidence.ts`, `evidence-share` function | Complete | Rules (`document-integrity`, `remote-video`) | Server actions untested |
| | Media redaction | `media-process.ts` | **Placeholder on production** | Env-dependent (fails without Python) | Needs a separate worker; endpoint returns 501 |
| | Safeguarding, property register | suite collections | Partial | Config only | |
| | Documents library, templates, PDFs | `documents.*`, upload route | Complete | Rules + DB | |
| | Forms and submissions | `config/forms`, legacy JSON | Complete | None | |
| **Command and control** | Live board, dispatch, welfare | `prototype/command`, `domain/board` | Complete | Rules (`board.test`) | Data comes from legacy JSON collections |
| | Lone worker timers, overdue sweep, assistance requests | `field-ops.ts`, `instrumentation.ts` | Complete | None | Sweep runs in the web process (risk O-02) |
| | Emergency activations | `emergency.raiseAlert` | Complete | None | Does not call 999 by design |
| | Escalations, major incidents, control log | suite collections | Partial | Config only | |
| | Handovers | `handovers.accept` | Complete | Rules (`handover.test`) | |
| **Intelligence** | Intelligence reports with approval | legacy JSON `intel` | Complete | Rules (`access-matrix`) | |
| | Persons, vehicles, exclusions | **Duplicated**: legacy `records`/`persons`/`vehicles` JSON and new suite collections `persons`, `vehicles` | Duplicated | Rules (legacy only) | Two stores for the same subject; must be reconciled before any data migration |
| | Locations, sightings, associations, warning markers, briefings | suite collections | Partial | Config only | No link analysis |
| **Communications** | Channels, direct, groups, client guest channels, retention, integrity chain | `chat.ts`, `chat_*` tables | Complete | Rules (7 chat test files) | Live signal optional (`CHAT_SIGNAL_SECRET`) |
| | Legacy messaging on `operational_records` | `communications.*` actions, `prototype/communications` | **Duplicated** | Rules (`message-thread`) | Still reachable through the API; several UI files orphaned |
| | Announcements, shift handovers | chat kinds, handovers | Complete | Rules | |
| | Push notifications | `push.ts`, `sw.js` | Complete | None | Needs VAPID keys |
| | Email | `email.ts`, `email-templates.ts` | Complete | Rules (`email-templates`, `sender`) | Sent inline, no retry (risk O-03) |
| **Site management** | Sites | `admin.saveSite`, onboarding | Complete | Rules (onboarding) | |
| | Assignment instructions, risk assessments, emergency procedures | suite collections | Partial | Config only | Instruction acknowledgements collection exists |
| | Patrol routes, checkpoints, runs, scanning | `patrols.*` | Complete | Rules (`patrol.test`) | QR/NFC/typed codes matched on the server |
| | Patrol schedules, response jobs, keyholding, inspections | suite collections | Partial | Config only | Missed scheduled patrols are not detected |
| **Client management** | Clients, contacts, contracts, service levels | suite collections | Partial | Config only | |
| | Client reports | `portal-reports` collection | **Partial (misleading)** | Config only | Status "Visible to client" exists, but **there is no client-facing page that shows reports**. The only client surface is the guest chat link |
| **Commercial administration** | Plans and entitlements per company | `tenant_entitlements`, platform console | Partial | Rules (`brand.test`) | |
| | Quotes, invoicing, billing, subscriptions, payments | — | **Missing** | — | |
| **Analytics** | Dashboards, insights, CSV exports, labour costs | `suite.dashboard`, `domain/insights` | Partial | Rules (`insights`, `csv`) | Summary tiles; no charts or scheduled reports |
| **Administration** | Settings, roles, permissions, modules, terminology, forms, approvals, retention, legal hold, branding, sessions, devices | `administration.ts` | Complete | DB (`administration-access.sql`), Rules | |
| | Company onboarding wizard | `onboarding.ts` | Complete | Rules (`onboarding.test`) | |
| **Assets** | Register, inspections, maintenance | suite collections | Partial | Config only | No issue/return workflow |

## 2.2 Product surfaces named in the brief

| Surface | State | Notes |
| --- | --- | --- |
| Company portal (desktop) | Complete | `src/prototype/portal`, `prototype/suite` |
| Officer PWA | Partial | Mobile views in the same app, `manifest.webmanifest`, `sw.js`, offline outbox. Offline covers operational records only; evidence uploads need a connection. Not installable as a separate app |
| Client portal | Partial | Guest chat link per client contact (`/client`). No client sign-in, no reports, no service performance view |
| Careers portal | **Missing** | |
| Internal Vardren administration | Partial | `/console`: companies, plans, suspension, support codes, audit. Access by `PLATFORM_ADMIN_EMAILS` (risk S-05) |
| Dedicated background worker | **Missing** | Sweep in web process, `pg_cron` for retention, everything else inline |
| Public website | Complete | `(marketing)` routes |

## 2.3 Mocked, placeholder and dead code to remove

| Item | Location | Action |
| --- | --- | --- |
| `dataSource === "mock"` branches (35) and demo sign-in steps | `src/prototype/auth.tsx`, `store.tsx`, `file-upload.tsx` and others | Remove in Phase 2; behaviour unchanged because the value is fixed to `"api"` |
| `services/mock/data` used as a type source | `server/workspace.ts`, `server/evidence.ts`, `domain/admin.ts`, `domain/message-thread.ts`, `services/contracts.ts` | Move types to `packages/domain` |
| Orphaned legacy messaging UI | `prototype/communications/{broadcast-dialog,conversation-list,direct-dialog,group-dialog,attachments}.tsx` | Delete after confirming no dynamic import |
| Retired `client-feed` route | `src/app/api/client-feed` | Keep (returns 410 to old links) until a fixed date, then remove |
| Redaction endpoint | `api/evidence/redact` | Keep 501 until the worker exists |
