# Vardren launch audit

Status: 15 December 2026. Audit of what is unfinished against the ten product areas, and what phase 1 (branch `launch/phase-1`) fixed.

## How the audit was done

- Read every module definition in `src/config/suite/apps.ts` and `collections.ts` against the ten product areas.
- Searched the screens for actions that only show a message ("Prototype: … would …", simulated scans, local-only timers) and checked whether each is hidden outside the demo data source.
- Checked the README's own list of features that are not built yet.
- Ran the type check, every test suite, lint and a production build.

## Product areas

| Area | Where it lives | State after phase 1 |
| --- | --- | --- |
| Workforce Management | Workforce app (roster, shifts, open shifts, swaps, coverage, labour costs) | Built. Rostering with conflict checks, open shifts and costs. |
| Human Resources | Human Resources and Recruitment apps | Built. Employee record, onboarding gate, contracts, leave, absence, cases, performance, recruitment through to hire. |
| Time & Attendance | Workforce, My Workplace, Payroll | **Fixed in phase 1.** Officers had no way to clock in: attendance could only be typed by a manager, and timesheets were typed totals. Officers now clock in and out on mobile, and managers create timesheets from attendance. |
| Security Operations | Operations and Evidence apps | Built. **Fixed in phase 1:** the evidence chain-of-custody PDF and the statement copy were placeholders. The "witness signs the link" demo button showed in the live app and could mark a statement as signed on the device. It is now hidden outside demo mode. |
| Command & Control | Command app | **Fixed in phase 1.** The lone-worker timer was a reminder on the phone only, and "Request a colleague" showed a message without telling anyone. Both are now server records that alert control. |
| Compliance | Training & Compliance app | Built. SIA licensing, vetting, right to work, qualifications, training and the compliance matrix. |
| Site Management | Clients & Sites, Patrols & Response | **Fixed in phase 1.** Routes and checkpoints could be set up, but the officer's patrol screen used a separate demo list and a "tap to simulate scan" button. Patrols now run against the real routes with QR, NFC or typed-code scanning. |
| Communications | Communications app | Built. Channels, direct and group messages, client guest channels, handovers. |
| Client Portal | Client Portal app and `/client` | Built. |
| Analytics | Analytics app | Built: summary tiles per area, CSV exports and labour costs. |

## Phase 1 changes

1. **Clock in and out.** A card on the mobile home screen records server-timed attendance, with the method and, if allowed, the location. Double clock-ins, reversed times, breaks longer than the shift and shifts over 24 hours are refused. Workforce → Timesheets → *Create timesheets* totals completed attendance per person for a period. Overtime is the time above contracted hours, and nobody is given a second timesheet for the same period. My Workplace now shows *My attendance*.
2. **Patrol scanning.** Officers start a patrol on a real route. Each checkpoint can be recorded by camera QR scan (BarcodeDetector), NFC tap (Web NFC, Android Chrome) or typed code. Codes are matched on the server, so duplicates, tags from other routes and unknown codes are refused. If a tag cannot be scanned, the officer can record it manually with a reason. Finishing with missed checkpoints, or aborting, needs a reason.
3. **Lone worker and assistance.** Timers are stored on the server. Within a minute of the due time, the app server marks an overdue timer and alerts controllers and supervisors in the app and by push, even if the officer's phone is off. "Request a colleague" creates an assistance request in Command and alerts control. New Command pages: *Lone worker* and *Assistance requests*.
4. **PDF exports.** Branded PDFs for the evidence chain of custody, statement copies (with no address, phone or date of birth) and patient report handover copies. Each export is recorded.
5. **Email.** Optional Resend delivery for staff invitations and witness approval links. When it isn't configured, staff share the private link themselves, as they do today.
6. **Tagline.** Updated to "Your workforce. Your operations. One platform." across the website, metadata, footer and README.

Tests: `tests/attendance.test.mjs` and `tests/patrol.test.mjs` cover the new rules, and both run as part of `npm run test:workflows`.

## What needs Kyle (cannot be finished in code alone)

| Item | What is needed |
| --- | --- |
| Email delivery | A Resend account with a verified sending domain. Set `RESEND_API_KEY` and `EMAIL_FROM` on Railway. |
| Push alerts for lone-worker and assistance | VAPID keys on Railway (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), if they aren't set already. Without them, alerts appear in the app only. |
| Media redaction | A separate worker service with Python 3.12 and FFmpeg (the scripts are in `scripts/redaction/`). This is a Railway deployment decision. |
| CCTV and body-worn video sync | Partner API access and credentials for each vendor you want (for example Axon or Motorola). Direct HTTPS import already works. |
| Emergency services | Vardren deliberately doesn't call 999. Any integration would need a formal agreement with an approved provider. Treat this as a policy decision, not a launch blocker. |
| Device wipe (MDM) | An MDM provider (for example Intune). Vardren already revokes sessions per device. |
| Legal review | The statement declarations are marked "Legal review needed" in the app. Have a solicitor approve the Scottish, England and Wales, and Northern Ireland wording before launch. |

## Suggested phase 2

- Geofenced clock-in: store site coordinates and warn or block when an officer clocks in far from the site (the distance helper already exists in `src/domain/attendance.ts`).
- Patrol schedules: alert when a scheduled patrol is not started on time.
- Turn the Deputy roster preview into an import.
- Charts in Analytics, beyond the current summary tiles.
- Clear the 39 lint errors that existed before this work (React hooks rules). They don't affect the build, but they should be tidied.
