/**
 * Soft colour coding. A person (or a shift type) gets the same tint everywhere, so a week reads at a glance.
 * Every tint pairs a fill with its own ink, checked for AA contrast in all appearances (tests/design-tokens.test.mjs).
 * Colour is never the only signal: the name, time and state text are always shown too.
 */
export const tints = ["amber", "mint", "peach", "lavender", "sky", "blush"] as const;
export type Tint = (typeof tints)[number];

/** Whole class names, written out so Tailwind can see them. */
export const tintClass: Record<Tint, string> = {
  amber: "bg-tint-amber text-tint-amber-ink",
  mint: "bg-tint-mint text-tint-mint-ink",
  peach: "bg-tint-peach text-tint-peach-ink",
  lavender: "bg-tint-lavender text-tint-lavender-ink",
  sky: "bg-tint-sky text-tint-sky-ink",
  blush: "bg-tint-blush text-tint-blush-ink",
};

/** A stable tint for an identifier: the same person always gets the same colour. */
export function tintFor(id: string | null | undefined): Tint {
  if (!id) return "amber";
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return tints[hash % tints.length];
}
