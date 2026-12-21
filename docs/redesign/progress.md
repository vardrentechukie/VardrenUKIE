# UI redesign progress

Central tracker for the redesign. Updated in each stage's pull request. Status words are literal: **done** means implemented and verified as stated; **partial**, **blocked** and **not started** are used where they apply.

Last updated: 18 December 2026 (stage 2).

## Stages

| # | Stage | Status | PR |
| --- | --- | --- | --- |
| A | Development environment with synthetic data | done | #52 |
| 0 | Inventory and plan | done | artifact "Vardren UI redesign plan" |
| W | White-label removal and single brand configuration | done (separate thread) | #50 |
| L | Mobile lock screen investigation and removal | done (separate thread) | #48 |
| 1 | Design system foundation | **done** except items under "Known limitations" | #54 |
| 2 | App Router architecture and company shell | **partial**: routes, server session, shell and tests done; see "Stage 2: scope and what is not done" | this PR (stacked on #54) |
| 3 | Authentication and launchpad | not started | |
| 4 | Workforce | not started | |
| 5 | HR and recruitment | not started | |
| 6 | Compliance, clients, reporting | not started | |
| 7 | Security operations, intelligence, patrols | not started | |
| 8 | Officer PWA | not started | |
| 9 | Command centre | not started | |
| 10 | Communications and Theo | not started | |
| 11 | Client and candidate portals | not started | |
| 12 | Platform administration | not started | |
| 13 | Account settings | not started | |
| 14 | Hardening and visual regression sweep | not started | |

## Visual direction (19 December): warm, soft, rounded

Kyle supplied a reference image (roster plus officer phone). It is the visual direction for every remaining stage. Third-party content, wording and brands from the image are not used.

What changed: warm cream surfaces in light and a warm dark in dark mode; a dark pill-shaped icon rail (icons by default, "Show labels" toggle); rounded white section card; soft per-person pastel shift chips (`src/lib/tint.ts`, tokens `--tint-*`); stat tiles; a call-to-action colour (`--action`, now the Vardren logo violet; it was orange in the first cut); a hero "today's shift" card with slide to clock in; a dark pill tab bar on phones. The control-room theme keeps its cool dark palette.

Where the image conflicts with the earlier brief, and what was chosen:

| Earlier rule | Image | Choice |
| --- | --- | --- |
| Near-black and charcoal with off-white and pastels, restrained purple-to-blue gradient | Cream and peach backgrounds, orange primary action | Cream surfaces; Kyle then asked for the logo colour instead of orange, so `--action` is the logo violet (`#5b50e0` light, `#8b84ee` dark). Ink `#19191d` stays for selected states and the rail; brand purple stays for focus, links and Theo. Logo, app icon and brand gradient untouched. |
| WCAG 2.2 AA | White text on the orange (about 2.8:1) | Resolved by the violet: white on `--action` is AA in light; dark ink on the lighter violet in dark. `--action-text` for text. Every pastel tint pairs with its own ink, checked at 4.5:1 in light, dark and control (`tests/design-tokens.test.mjs`). |
| Avoid excess rounding | Pill buttons, large radii | Buttons were already pills; card radii raised modestly (18px and 24px). |
| No decorative emoji, security-operations content | Greeting emoji, café and wages content | Not used. Stat tiles show only real data (scheduled hours, unfilled, waiting, accepted); no wages budget. |
| Accessible alternatives to drag | Slide to clock in | The handle is a button: Enter, Space or screen-reader activation confirms. Mouse and touch need a drag past 90%. Reduced motion respected. Existing clock-in rules unchanged. |
| Brand typeface | Rounder font | Brand sans kept. |
| Colour never the only signal | Colour-coded people | Name, time and state text always shown; unfilled shifts are dashed, drafts dashed. |

Stages 3 to 14 build on these tokens and components. New CTAs use `Button` (`primary`, the logo violet); selected states use the `dark` variant or `bg-rail`; people and shift types use `tintClass`. Not redone yet: officer PWA layout (stage 8), other suite views keep some old colours until their stage. The marketing site is unchanged apart from a slightly warmer muted grey where it shares text tokens.

## Stage 1: what changed

- **Tokens** (`src/styles/tokens.css`): added a designed dark appearance and an always-dark control-room appearance (`data-theme="control"`), a brand gradient taken from the approved icon, control-height, row-height, layout-width and z-index scale tokens, and wide-screen breakpoints (`3xl`, `4xl`). Light values are unchanged.
- **Theme provider** (`src/lib/theme.ts`, `src/components/providers/theme-provider.tsx`): light, dark and system, stored per device, applied before first paint. `ForceTheme` fixes the appearance for the control room (and the public website, which is always light). Account-level sync is stage 13.
- **New components** (`src/components/ui`): popover, radio group, progress, kbd, breadcrumbs, pagination, banner, stepper, segmented control, split view (master and detail), calendar, date picker (dd/mm/yyyy, ISO values), combobox, command palette.
- **Component catalogue**: Storybook 11 (`npm run storybook`, `npm run build-storybook`) with an appearance switcher and the accessibility add-on.
- **Visual and accessibility tests**: `npm run test:visual` builds nothing itself; run `npm run build-storybook` first. It opens every story in light, dark and control, fails on serious or critical axe violations (WCAG 2.2 AA tags) and compares screenshots with the committed baselines.
- **Token tests** (`tests/design-tokens.test.mjs`, in `test:workflows`): contrast of 19 key foreground and background pairs in all three appearances, token coverage, gradient and brand parity, theme resolution and boot-script safety.

## Stage 2: what changed

- **Real routes for the company workspace.** `/company`, `/company/[application]` (opens the first section), `/company/[application]/[section]`, `/company/notifications` and `/company/profile` are App Router pages with route-level `loading`, `error` and `not-found` states, `Link` navigation, browser history and deep links. The rewrite that served `/company/*` from the old single-page application is removed. `/login`, `/app` and `/[company]` still use the old application until stage 3; once signed in they send people to `/company` (to the requested page when `?next=` is a safe `/company` path).
- **Server-side session and authorisation.** `src/app/company/layout.tsx` calls `loadCompany()` (`src/server/company-session.ts`), which runs the existing `context()` (session, organisation membership, MFA, device lock, suspension) and `suite.apps` (role and plan entitlement) once per request. Signed-out visitors are redirected to `/login?next=` with the page they asked for. A page whose application is not in the person's entitled list, or whose section does not exist, is not found; folded sections redirect to the section that now holds them. `src/proxy.ts` only forwards the requested path.
- **Active organisation.** Still chosen at sign-in, now also kept in an httpOnly `vardren_org` cookie set by `POST /api/session/organisation`, which checks membership and same origin. The cookie is only a hint: `context()` re-checks membership on every request, and a forged value for another company shows an error, not that company's data (tested).
- **Shell** (`src/components/company`): 48px header with breadcrumbs, search (Ctrl or Cmd + K), New, notifications and an account menu with Light, Dark and Match this device; application sidebar (collapsible, remembered); contextual section navigation; phone bottom bar, menu and section sheets; skip link; Theo bubble for administrators, schedulers and payroll roles as before. Flat panels, 1px borders and 32px controls replace the floating glass panels and pill buttons in the shell itself.
- **Old screen engine removed.** `src/prototype/suite/workspace.tsx` is deleted; its section renderer moved to `src/components/company/section-view.tsx` and its search to `search.tsx`. The suite views themselves (roster, directory, collections) are unchanged and move in stages 4 to 6.
- **Transitional legacy host** (`src/components/company/legacy-host.tsx`). Incidents, occurrence book, intelligence, control, records, insights, codes, administration, notifications and the phone screens (pocket notebook, profile) still read the shared prototype store. The host signs that store in from the same server session (`applyWorkspaceSession`, extracted from the sign-in flow) and renders the section. It shrinks as stages 7 to 9 move those sections onto their own routes.

## Stage 2: scope and what is not done

- **Not done in stage 2:** organisation switcher (stage 3, with `/select-organisation`); favourites and recents; detail-panel slot and a shared page header component (introduced with the workforce and HR stages, where the first real detail panels are); the notification bell shows an unread count only after a legacy section has loaded, because notifications are still held in the legacy store; section addresses still use the existing section ids, so the target tree in `src/config/routes.ts` (for example `/company/people/employees/[id]` record pages) is not fully reached yet. Record-level pages arrive with each workspace stage.
- **Existing views keep their old look.** Pill buttons, large radii and hard-coded chip colours inside suite views and legacy sections are retuned in the stage that owns each view; this stage changes the frame around them.
- **Not-found pages return HTTP 200.** With streaming, the status line is sent before the section is validated. The page shows the not-found state, but crawlers and monitors will see 200. These pages are private and `noindex`, so this is cosmetic; revisit if the platform adds uptime checks on deep links.
- **Locked devices** (PIN lock, server answer 423 on first load) are sent to `/login?reason=locked`, where the existing lock step handles them; the in-shell lock overlay works once the shell is open.

## Workspace loading screen

`Splash` (`src/components/brand/splash.tsx`) is redesigned: the dark navy panel, drifting glows and spinning ring are replaced by the wordmark, one line of status and a slim indeterminate bar on the current theme's surface (light and dark, no colour flash). The bar stops under reduced motion. `/company` now says what it is doing ("Checking your session and access"). Checked: `tsc --noEmit`, ESLint on the changed files, and light, dark and mobile screenshots from the dev server. No screenshot baseline covers it yet.

## Routes completed

`/company`, `/company/[application]`, `/company/[application]/[section]` (all 18 applications and about 150 sections), `/company/notifications`, `/company/profile`.

## Components migrated

New in stage 2: `CompanyShell`, `Sidebar`, `SectionNav`, `MobileBar`, `MenuSheet`, `SectionsSheet`, `NewSheet`, `CompanySearch`, `SectionView`, `LegacyHost`. Existing suite views and legacy sections are unchanged and still use their earlier shapes.

## White-label functionality removed

Done in #50 (separate thread). This branch is stacked on it and adds nothing white-label related. `tests/design-tokens.test.mjs` asserts the dark appearance leaves the brand identity colours untouched.

## Database migrations

None in stages A, 1 and 2. No migration has been applied anywhere.

## Security findings

- Lock screen "any four digits unlock": handled in #48 by its own thread.
- Stage 2: tenant isolation of the new routes is tested end to end (a Harbour administrator holding a forged cookie for Northgate's organisation id sees an error and no Northgate data; the organisation route refuses another company's id and other origins). Role scope is tested (an officer opening `/company/payroll/...` gets not found).
- Stage 2: the seed produced incidents with an empty `details` document, which crashed the legacy Incidents screen on main as well; fixed in the dev-environment seed (the application reads incidents from that document).
- Dev environment: scripts refuse non-local databases; synthetic accounts use real sign-up and TOTP enrolment, so authentication and tenant isolation are exercised, not bypassed.

## Screenshots

Before and after captures are kept in the project files under `ui-redesign/screenshots/` (`before/` is main at 2b6c8c3 in light; `stage1-dark/` is the existing screens in the new dark appearance). Component baselines are in `tests/visual/__screenshots__`.

## Tests executed in stage 1

| Check | Result |
| --- | --- |
| `tsc --noEmit` | pass |
| ESLint on changed folders | pass (1 existing warning, `<img>` in evidence preview) |
| `npm run test:workflows` | 247 of 247 pass (includes 10 new design-token tests) |
| `next build` (production) | pass |
| Storybook build | pass |
| `playwright test` (axe and screenshots, 8 stories x 3 appearances) | pass; baselines generated in this stage, so this run proves accessibility, not regression |
| Database-backed suites (`test:isolation`, `test:sql`) | not run in this stage |

## Tests executed in stage 2

| Check | Result |
| --- | --- |
| `tsc --noEmit` | pass |
| ESLint on the new folders | pass (warnings only, in legacy files that were already there) |
| `npm run test:workflows` | 254 of 254 pass (adds `tests/company-routes.test.mjs`) |
| `next build` (production, Cache Components) | pass; `/company` routes are partial prerender |
| `npm run test:e2e` against the synthetic environment (10 tests: signed-out redirect, deep links, history, reload, not-found, officer scope, forged organisation cookie, cross-site refusal, theme persistence, keyboard search, axe serious/critical in light and dark) | pass |
| Real sign-in through the login screen (password then TOTP) as a scheduler, from a deep link | lands on the deep link (manual script, not committed: it needs the dev branch's TOTP helper) |
| Database-backed suites (`test:isolation`, `test:sql`) | not run |

## Known limitations and outstanding

- Existing screens that hard-code colours (roster and calendar shift chips use raw Tailwind palette and white backgrounds, some `text-[#19191d]`) do not follow dark mode yet; they are fixed as each workspace is migrated. In the dark screenshots this is visible on the schedule.
- No ESLint rule yet blocks new raw colours; planned with the stage 2 shell so existing violations can be fixed first.
- Screenshot baselines are Linux Chromium; other platforms may differ by anti-aliasing.
- Storage uploads and realtime chat signals are not available in the local environment.
- Theo's avatar (supplied by Kyle) is in use for the floating button, panel header and Theo's replies (`src/components/brand/theo-avatar.tsx`, assets in `public/theo`, 192px and 64px WebP). The dedicated Theo workspace (stage 10) will reuse it.

## Architectural decisions

1. Appearance is a device preference now and an account preference in stage 13; `control` is never a preference.
2. Dates in components are ISO strings, displayed dd/mm/yyyy, to avoid time-zone drift.
3. The component catalogue is Storybook, tested through the built static site so the same tokens and CSS as the product are used.

## Phone follow-up (19 December)

The phone menu bar is fixed flush to the bottom edge (not floating). On phones, Today shows only the person's own shifts and next steps; the admin figures, "Needs you", "Who is off", onboarding and the three-week absence calendar are desktop-only (`hidden md:*`). The hero card uses the brand gradient with white text.

## Section navigation (19 December)

Every application's section list is now a top bar in the same dark pill as the application rail (`SectionNav`): one scrolling row under the header on every screen size, current section highlighted and scrolled into view, groups separated by headings. It replaces the left panel and the phone "Sections" sheet. Links, permissions and the `<name> sections` landmark name are unchanged, and the content area gets the full width.

## Settings (20 December)

Settings opens on a landing page of tiles grouped by what they do (Your organisation, People and access, How work runs, Records and connections). Each tile opens one of the sixteen real administration screens (organisation, sites, modules, terminology, users, roles, sessions and devices, security, forms, incident categories, notification rules, approval workflows, communications, retention and legal holds, audit log, integrations); nothing was added. A section has a back button and its own address (`#users`) so it can be linked and the browser back button works. The save bar only appears when there are unsaved changes (with Discard and Save). The empty single-entry section bar is hidden. Cards use the warm style.

## Yellow, black and white direction (21 December)

Kyle replaced the warm cream and violet direction with his own palette, logo and three references (dashboard, landing, PWA). This supersedes the warm direction above.

- Palette (src/config/brand.ts, src/styles/tokens.css): Electric Yellow #FAF101, black, white, light grey #E4E4E4, lavender #B8BCEA, peach #FBDFB7, mint #CEF0E4, ice #C2EDF1, lilac #EBDCF3. Old token names are aliased to the new values so nothing references a removed colour.
- Module colours (src/lib/modules.ts): Today yellow, workforce lavender, incidents/intelligence/evidence peach, HR/recruitment/My work mint, rostering ice, messages lilac, command and patrols black.
- Rules: yellow is only ever a background with black text (yellow on white is about 1.1:1); light grey is never text; buttons are black in light mode and yellow with black text in dark mode; red, amber and green status colours are kept for safety; colour is never the only signal.
- Logo: the supplied PNG, cropped and resized (not redrawn). App icon is the V on white. On yellow the logo sits on a white chip so its yellow stroke stays visible.
- Done: tokens, emails/PDF accent, company sidebar (white, black active pill, module-colour icon tiles), header logo, sign in/sign up (yellow brand panel with the four module cards; yellow header and white sheet on phones), officer phone Today (big yellow card, round black shortcuts, 2x2 pastel cards), phone bottom bar (white, raised black New button), public website (dotted grey canvas, yellow highlight, outlined Book a demo), platform admin active state.
- Not yet restyled individually: inner suite pages inherit the tokens but were not each reviewed; the unrouted prototype phone screens keep their black header.

## Rebuild of layouts, stage 1: frame, Today and shared components (21 December)

Kyle asked for new layouts and page structures, not a recolour. Reference: the dashboard image (floating white panels on a pastel wash, large rounded cards, black pill filters, round arrow buttons) and the PWA image.

- App frame (src/components/company): pastel wash canvas (`app-wash`), a floating white sidebar carrying the logo, a floating white top bar with wide search, New, notifications and the person's name, and section tabs as outlined pills with the current one black.
- Today (desktop): a greeting header, large stat cards with the value in big type and a status pill in words, a "Needs you" card with filter pills, a "Who is off" week of round day markers, a "Coming up" table, and onboarding progress. The phone Today from PR 80 is kept.
- Shared pieces used by every module page: `Widget` (white card, large title, round arrow) and `PillFilter` (src/components/ui/widget.tsx), `Figures`, `Page`, record lists, tables, drawers (a floating rounded panel), badges as pastel pills, empty states, pill buttons.
- Record collections now default to a readable list (title, reference, person, site, last change, status pill) with a Table switch that is remembered.
- Pending in later stages: per-module pages that still use their own layouts (roster grid, command board, intelligence, documents, settings, officer phone screens).

## Rebuild of layouts, stage 2: module pages (21 December)

- Module overview pages open with a hero card in the module colour (lavender workforce, peach incidents, mint HR, ice scheduling, lilac messages, black command) above the stat cards.
- Pill tabs everywhere (shared Tabs, registers, insights); underline tabs removed.
- Settings landing is a grid of pastel cards by group. Messages use lilac bubbles and badges.
- 28 files with the old bordered panel pattern now use the rounded card; legacy Page and Panel share the new components.

## Officer phone app tiles (claude/rebuild-phone)
The application grid on the officer phone home and in the app drawer is now rounded pastel tiles (rotating tints, black text) instead of a ruled grid. Selected-in-edit state uses a ring, not colour alone.
## Roster rebuild (claude/rebuild-roster)
Schedule board restyled to the new frame: white rounded board, black day pill for today with weekday over date, officer and post rows as soft rounded cards with larger avatars, pastel shift chips, outlined week navigation, pill view switch. Behaviour is unchanged.

## Today rebuilt (claude/redesign-today)
Desktop Today is a new layout: a large Electric Yellow hero (greeting, one-line summary of decisions and who is off, black "Review decisions" plus shortcut pills), Who is off beside it, a row of pastel stat cards, then Needs you as soft rows and Coming up as dated cards with Onboarding. The phone Today is unchanged.

## Sign-in panel logo (claude/auth-big-logo)
The small white wordmark chip on the yellow panel is gone. The top-left corner of the panel is cut out in white with curved inner corners and holds the large logo (52px high).

## Secure sign-in (claude/auth-secure-redesign, stacked on claude/auth-big-logo)
Visual: no filled boxes or pills behind text on the yellow panel (plain-text assurances separated by rules), outlined icon, secure-access card around the form.
Behaviour (no database changes, existing MFA, rate limits and 8-hour sessions unchanged):
- Breached-password check on sign-up, change and reset (Have I Been Pwned range API, hash prefix only, skipped if unreachable; `PASSWORD_BREACH_CHECK=off` disables).
- New-device email alert using the existing `newDevice` template, when a sign-in comes from a browser and system not seen in the account's earlier sessions (needs RESEND_API_KEY and EMAIL_FROM).
- Idle sign-out after 30 minutes with a two-minute warning, shared across tabs; the control room (command) is exempt. Login explains why with `?reason=idle`.
- Account security lists where the account is signed in and can end any session.
- Clearer message when sign-in is rate limited.
