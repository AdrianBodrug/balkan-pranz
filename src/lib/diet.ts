import type { T } from "./i18n";

export const DIET_RESTRICTIONS = ["nuts", "peanuts", "lactose", "milk", "eggs", "gluten", "fish", "shellfish", "soy", "sesame"] as const;
export type DietRestriction = (typeof DIET_RESTRICTIONS)[number];

export function orderedRestrictions(values: readonly string[]): DietRestriction[] {
  return DIET_RESTRICTIONS.filter((restriction) => values.includes(restriction));
}

export function formatDietRestrictions(restrictions: readonly string[], note: string | null, t: T): string {
  const labels = orderedRestrictions(restrictions).map((restriction) => t(`diet.restriction.${restriction}`));
  if (note) labels.push(note);
  return labels.join(", ");
}

/** Allergies / diet notes: one short line of free text, or nothing. */
export function cleanDietNote(s: unknown) {
  return String(s ?? "").trim().replace(/\s+/g, " ").slice(0, 160) || null;
}
