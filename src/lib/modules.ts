/**
 * One colour per module, from Kyle's palette (src/styles/tokens.css, --module-*). The colour helps people recognise where they are;
 * the module name is always shown or announced too, so colour is never the only signal.
 *   Dashboard (Today) yellow · Workforce management lavender · Incident management peach · Human resources mint ·
 *   Scheduling and rostering ice blue · Theo lilac · Command and control black.
 */
export type ModuleColour = "dashboard" | "workforce" | "incidents" | "hr" | "scheduling" | "theo" | "command";

const byApp: Record<string, ModuleColour> = {
  today: "dashboard",
  workforce: "scheduling",
  hr: "hr", recruitment: "hr", workplace: "hr",
  operations: "incidents", intelligence: "incidents", evidence: "incidents",
  command: "command", patrols: "command",
  communications: "theo",
};
export const moduleOf = (appId: string | null | undefined): ModuleColour => (appId ? byApp[appId] ?? "workforce" : "dashboard");

/** Whole class names, written out so Tailwind can see them: a fill and the icon colour that reads on it. */
export const moduleTile: Record<ModuleColour, string> = {
  dashboard: "bg-tint-amber text-black",
  workforce: "bg-tint-lavender text-black",
  incidents: "bg-tint-peach text-black",
  hr: "bg-tint-mint text-black",
  scheduling: "bg-tint-sky text-black",
  theo: "bg-tint-blush text-black",
  command: "bg-black text-white ring-1 ring-white/20",
};
