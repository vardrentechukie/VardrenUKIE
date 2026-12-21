/**
 * Version 1 launch scope. Six launch modules (Workforce, People, Operations, Clients & Sites, Communications, Reports) plus Home and Settings.
 *
 * Features outside that scope are deferred, not deleted: their tables, records, code and security controls stay, and existing data can still be
 * exported or erased. They are off for every company unless a platform administrator grants the feature explicitly, so a company on the default
 * plan (`apps` is null) never gets them. The server enforces this when it works out which applications a company holds, so hiding a link is not
 * what keeps them closed.
 */
export type DeferredFeature = { id: string; label: string; apps: readonly string[]; collections: readonly string[]; nav: readonly string[]; reason: string };

export const deferredFeatures: readonly DeferredFeature[] = [
  { id: "intelligence", label: "Intelligence", apps: ["intelligence"], collections: [], nav: [], reason: "Standalone intelligence is planned for a later release." },
  { id: "recruitment", label: "Recruitment and careers", apps: ["recruitment"], collections: [], nav: [], reason: "Full recruitment and the careers portal are planned for a later release." },
  { id: "assets", label: "Asset management", apps: ["assets"], collections: [], nav: [], reason: "Advanced asset management is planned for a later release." },
  { id: "portal", label: "Client portal", apps: ["portal"], collections: [], nav: [], reason: "The external client portal is planned for a later release." },
  { id: "command-advanced", label: "Advanced command and control", apps: [], collections: ["escalations", "major-incidents"], nav: ["dispatch", "escalations", "major", "emergency", "briefings"], reason: "Dispatch, escalations and major-incident management are planned for a later release." },
];

const tokenOf = (id: string) => `deferred:${id}`;
export const deferredToken = tokenOf;
export const deferredIds = deferredFeatures.map((entry) => entry.id);

/** The stored entitlement list names a deferred feature only when it holds its token. A null list grants every launch module and nothing deferred. */
export const deferredGranted = (stored: readonly string[] | null, id: string) => !!stored && stored.includes(tokenOf(id));

export const deferredByApp = (appId: string) => deferredFeatures.find((entry) => entry.apps.includes(appId));
export const deferredByCollection = (collectionId: string) => deferredFeatures.find((entry) => entry.collections.includes(collectionId));
export const deferredByNav = (appId: string, navId: string) => (appId === "command" ? deferredFeatures.find((entry) => entry.nav.includes(navId)) : undefined);

/** Applies the deferral to a set of application ids the plan would otherwise grant. Feature ids a company holds are added to the set so collection checks can see them. */
export function applyDeferral(appIds: readonly string[], stored: readonly string[] | null): Set<string> {
  const out = new Set<string>();
  for (const id of appIds) { const hit = deferredByApp(id); if (!hit || deferredGranted(stored, hit.id)) out.add(id); }
  for (const feature of deferredFeatures) if (deferredGranted(stored, feature.id)) out.add(`feature:${feature.id}`);
  return out;
}

/** True when this collection may be used, given the entitled set returned by applyDeferral. */
export const collectionAllowed = (collectionId: string, entitled: ReadonlySet<string>) => { const hit = deferredByCollection(collectionId); return !hit || entitled.has(`feature:${hit.id}`); };
