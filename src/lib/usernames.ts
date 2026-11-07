/** "Muțarschi" → "mutarschi"; usernames are firstname.lastname, lowercase, no diacritics. */
export function slugifyName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[șş]/gi, "s")
    .replace(/[țţ]/gi, "t")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function makeUsername(firstName: string, lastName: string): string {
  const f = slugifyName(firstName);
  const l = slugifyName(lastName);
  return l ? `${f}.${l}` : f;
}

/** Normalises whatever the user typed in the login box. */
export function normalizeLogin(input: string): string {
  return input
    .trim()
    .split(/[\s.]+/)
    .map(slugifyName)
    .filter(Boolean)
    .join(".");
}
