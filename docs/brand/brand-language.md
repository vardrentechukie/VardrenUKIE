# Vardren brand language

Source: Kyle Robb's brand brief, December 2026. This file is the working reference for copy; `src/config/brand.ts` holds the strings used in code.

## Foundations
- Company: Vardren Technologies. Product wordmark: **vardren.** (supplied artwork in `public/brand/`, never redrawn; in running text write "Vardren").
- Tagline: **Built from frontline experience.**
- Positioning: The complete workforce and operations platform for security companies.
- Descriptor: Workforce and operations management for security companies.
- Promise: Less administration. Better-connected teams. More time for security.
- Development started in 2026. This is not an incorporation date, so do not write "founded in 2026" or "established 2026" as a company fact.
- Market: United Kingdom only for now (SIA, Approved Contractor Scheme). The Our story vision still says "United Kingdom and Ireland" as an ambition; do not describe Irish support as available until it is built.
- Personality: professional, modern, confident, practical, approachable. Vardren is a security software company, not a security contractor.

## Modules (six launch modules, one platform)
| Name | Purpose | Website colour |
|---|---|---|
| Vardren Workforce | Scheduling, attendance, timesheets and payroll preparation (no statutory payroll) | Lavender |
| Vardren People | Employees, leave, licences, vetting and training | Mint |
| Vardren Operations | Incidents, occurrence book, notebook, patrols, live board, handovers | Peach |
| Vardren Clients & Sites | Clients, contracts, sites, assignment instructions, site documents | Light grey |
| Vardren Communications | Messaging, announcements, briefings | Ice blue |
| Vardren Reports | Operational, workforce and compliance reporting | Lilac |

Home and Settings are supporting workspaces inside the app.
The website lists only what exists today under "What is inside" and keeps everything else under "Planned or still being tested". Deferred for later and shown only as "Planned for later releases": Intelligence, advanced command and control, recruitment and careers, advanced assets, client portal, custom report builder, Theo. Do not move an item into "What is inside" until it is built and verified.
Headline: "Your workforce. Your operations. One platform." Supporting line: "Built from frontline experience." Calls to action: Book a demo, Explore the platform, Sign in. No public sign-up.
Founder: describe as having SIA Security Guarding licence experience (retail loss prevention, football match security, static guarding). Development began in 2026.

## Use
Security officers, frontline teams, connected operations, workforce management, officer welfare, operational efficiency, service delivery. British English throughout.

## Avoid
Unnecessary jargon; exaggerated AI claims; promises of guaranteed compliance; "industry-leading" or similar before that is established; anything that sounds like a security contractor; claims of customers, certifications or accreditation we do not have; any personal detail about the founder beyond name, title and "SIA-licensed Security Officer".

## Typography
Manrope for headlines and marketing (`--font-brand`). Inter for the application, documents and body text (`--font-sans`). Both are self-hosted through `@fontsource-variable`.

## Photography (none shipped yet)
Authentic only: frontline officers, control rooms, retail, football stadiums and events, corporate and industrial sites, operations managers using technology. No padlocks, shields, hackers, military imagery or stock-looking visuals. Slots needed: home hero visual, Our story, founder section (portrait), and one image per product page header.

## Website structure (Dec 2026 refinement)
Navigation: Product (dropdown of the six modules) | Solutions (dropdown of seven) | Pricing | About | Resources | Contact, with Sign in and Book a demo on the right.
Solutions pages are in `src/components/marketing/solutions.ts`; every bullet there must describe something the product does today.
`/resources` lists trust documents with an honest status. Only mark an item "Available" when the content exists and is true. Do not publish privacy, terms or data processing text until it has been properly written and reviewed.
Product screenshots: drop real screenshots (fictional demo data only) into `public/product/` as `workforce-rostering.png`, `officer-app.png`, `incident-management.png`, `people-and-licences.png`, `communications.png`, `clients-and-sites.png`, `reports.png`. The homepage "See the software itself" section appears automatically for each file that exists.
