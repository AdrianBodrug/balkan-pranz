/** Allergies / diet notes: one short line of free text, or nothing. */
export function cleanDietNote(s: unknown) {
  return String(s ?? "").trim().replace(/\s+/g, " ").slice(0, 160) || null;
}
