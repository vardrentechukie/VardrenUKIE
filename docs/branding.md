# Vardren brand

Vardren is one product with one identity. Every organisation, application, manifest, email, notification and generated report uses it.

- **Source of truth in code:** `src/config/brand.ts` (name, tagline, artwork paths, colours, browser and installed-app chrome). Colours mirror `src/styles/tokens.css`; `tests/brand.test.mjs` fails if they drift.
- **Organisations** appear by legal name in documents, selectors, emails and recruitment listings. They cannot change the application name, logo, colours, fonts, wording, sign-in page, manifest or domain.
- **Removed (December 2026):** white-label settings, brand versions and assets, custom logos, colours, fonts and terminology, custom sign-in text, custom domains, branded emails, PDFs and client portal, "Powered by Vardren", the legacy logo and accent setting, and the entitlements for them. White labelling may be reconsidered later; no placeholder remains.
- **Database:** migration `20261218060000_white_label_archive.sql` copies legacy configuration into `white_label_archive` and deprecates the `tenant_brand_*` tables. Nothing was dropped. Dropping the tables and the stored logo files needs explicit approval.
- **Kept on purpose:** `tenant_entitlements` (plan and module entitlements) and `tenant_reference_formats` (record numbering, used by `allocate_reference_v2`).

## Transactional emails

All email types share the renderer in `src/server/email-templates.ts`. The signature email design pairs the original Vardren wordmark with large editorial headlines, full-colour category heroes, interlocking geometric motifs, themed detail panels, electric-yellow action buttons, dark code panels and a black signature footer. Getting started and platform mail use yellow, account security uses black, workforce lavender, people mint, payroll peach, operations ice and recruitment lilac. Critical notices override the category with a black hero and a red labelled priority indicator; status always has a written meaning. Artwork is built with solid-colour presentation tables and works without downloading additional images. Organisations appear by name only. Platform emails use the Vardren Technologies sender context.

The layout uses presentation tables, inline styles, a narrow-screen media query and a fixed-width Outlook fallback. Every template also has a plain-text alternative. Keep subjects, links, expiry instructions and access restrictions intact when making visual changes.

Run `node --test tests/email-templates.test.mjs` to check the templates, and `node scripts/preview-emails.mjs` to generate the local preview gallery and individual sample HTML files. Previews contain invented data and never send email. Check real email-client rendering before production release; browser previews are not a substitute for Outlook, Gmail or Apple Mail tests.
