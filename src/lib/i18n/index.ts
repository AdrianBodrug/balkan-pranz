import { DICTS, type DictKey, type Lang } from "./dict";

export type { DictKey, Lang };
export type T = (key: DictKey, vars?: Record<string, string | number>) => string;

export function isLang(v: unknown): v is Lang {
  return v === "ro" || v === "ru";
}

export function makeT(lang: Lang): T {
  const d = DICTS[lang];
  return (key, vars) => {
    let s: string = d[key] ?? DICTS.ro[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

/** Pick the dish text in the user's language, falling back to the other one. */
export function pick(lang: Lang, ro?: string | null, ru?: string | null) {
  return (lang === "ru" ? ru || ro : ro || ru) ?? "";
}
