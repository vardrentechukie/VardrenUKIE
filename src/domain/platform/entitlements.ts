import { modules } from "../../config/suite/apps.ts";
import { deferredByApp, deferredFeatures, deferredGranted, deferredIds, deferredToken } from "../launch-scope.ts";

/**
 * Module entitlements for a company. `tenant_entitlements.apps` holds the lead application of each module the company has;
 * null means every module. "My work" and "Settings" come with every plan, so they are never stored or switched off here.
 */
export type ModuleChoice = { id: string; label: string; description: string };

/** The modules a platform administrator can switch on or off for a company, in the order the company sees them. */
export const sellableModules: ModuleChoice[] = modules.filter((entry) => !entry.included && !deferredByApp(entry.id)).map(({ id, label, description }) => ({ id, label, description }));

const sellableIds = new Set(sellableModules.map((entry) => entry.id as string));

export type EntitlementResult = { ok: true; apps: string[] | null } | { ok: false; reason: string };

/**
 * Checks a requested list. Unknown or non-sellable ids are refused (never silently dropped), duplicates collapse, and a list that
 * names every sellable module is stored as null so modules added later are not left out of a full plan by accident.
 */
export function normaliseEntitlements(requested: readonly string[] | null): EntitlementResult {
  if (requested === null) return { ok: true, apps: null };
  const tokens = new Set(deferredIds.map(deferredToken));
  const unknown = requested.filter((id) => !sellableIds.has(id) && !tokens.has(id));
  if (unknown.length) return { ok: false, reason: `Unknown module: ${unknown[0]}.` };
  const unique = [...new Set(requested)];
  const moduleIds = unique.filter((id) => sellableIds.has(id));
  if (!moduleIds.length) return { ok: false, reason: "Choose at least one module, or suspend the company instead." };
  // A full set of launch modules with nothing deferred is stored as null; a list that grants a deferred feature must stay explicit.
  return { ok: true, apps: moduleIds.length === sellableIds.size && unique.length === moduleIds.length ? null : unique };
}

/** The set of sellable modules a stored list grants (null grants all). */
export const grantedModules = (stored: readonly string[] | null): string[] => {
  if (stored === null) return sellableModules.map((entry) => entry.id);
  const lead = new Set(stored.map((id) => modules.find((entry) => entry.members.includes(id as never))?.id).filter((id): id is NonNullable<typeof id> => !!id));
  return sellableModules.map((entry) => entry.id).filter((id) => lead.has(id as never));
};

/** The deferred features (outside the version 1 launch scope) a stored list grants. A null list grants none. */
export const grantedDeferred = (stored: readonly string[] | null): string[] => deferredFeatures.filter((entry) => deferredGranted(stored, entry.id)).map((entry) => entry.id);
export const deferredChoices = deferredFeatures.map(({ id, label, reason }) => ({ id, label, reason }));
