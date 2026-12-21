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

## Products (one platform, not separate systems)
| Name | Purpose | Website colour |
|---|---|---|
| Vardren Workforce | Scheduling and attendance (also payroll review and export) | Lavender |
| Vardren Operations | Operational reporting (incidents, occurrence book, evidence, intelligence, forms, assets) | Peach |
| Vardren Command | Control room management | Yellow |
| Vardren People | Human resources | Mint |
| Vardren Connect | Internal communications | Ice blue |
| Vardren Compliance | Licensing, vetting and training | Mint |
| Vardren Client | Customer portal | Light grey |
| Vardren Insights | Reporting and analytics | Lilac |
| Theo | Integrated AI assistant (in development) | Lilac |

Brief gave colours for Workforce, Operations, People/HR, Communications and Analytics/Theo only. Command, Compliance and Client were chosen on the website and can change.
The signed-in app maps colours differently (`brand.colours.modules`: workforce lavender, incidents peach, HR mint, scheduling ice, Theo lilac, command black). The website follows the brief; the app is unchanged pending a decision.

## Use
Security officers, frontline teams, connected operations, workforce management, officer welfare, operational efficiency, service delivery. British English throughout.

## Avoid
Unnecessary jargon; exaggerated AI claims; promises of guaranteed compliance; "industry-leading" or similar before that is established; anything that sounds like a security contractor; claims of customers, certifications or accreditation we do not have; any personal detail about the founder beyond name, title and "SIA-licensed Security Officer".

## Typography
Manrope for headlines and marketing (`--font-brand`). Inter for the application, documents and body text (`--font-sans`). Both are self-hosted through `@fontsource-variable`.

## Photography (none shipped yet)
Authentic only: frontline officers, control rooms, retail, football stadiums and events, corporate and industrial sites, operations managers using technology. No padlocks, shields, hackers, military imagery or stock-looking visuals. Slots needed: home hero visual, Our story, founder section (portrait), and one image per product page header.

## Website structure (Dec 2026 refinement)
Navigation: Product (dropdown of the nine products) | Solutions (dropdown of seven) | Pricing | About | Resources | Contact, with Sign in and Request a demo on the right.
Solutions pages are in `src/components/marketing/solutions.ts`; every bullet there must describe something the product does today.
`/resources` lists trust documents with an honest status. Only mark an item "Available" when the content exists and is true. Do not publish privacy, terms or data processing text until it has been properly written and reviewed.
Product screenshots: drop real screenshots (fictional demo data only) into `public/product/` as `workforce-rostering.png`, `officer-app.png`, `incident-management.png`, `control-room.png`, `hr-and-compliance.png`, `communications.png`, `client-portal.png`. The homepage "See the software itself" section appears automatically for each file that exists.
