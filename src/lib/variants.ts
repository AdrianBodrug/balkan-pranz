import { randomUUID } from "node:crypto";
import type { OptionVariant } from "./db/schema";

export type VariantInput = { key?: string; nameRo: string; nameRu: string; nameEn: string };

const name = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, 30) || null;

/** Cleans a list of types from a form: drops empty rows, keeps existing keys, gives new rows a key. */
export function cleanVariants(list: VariantInput[] | undefined | null): OptionVariant[] | null {
  if (!Array.isArray(list)) return null;
  const seen = new Set<string>();
  const out: OptionVariant[] = [];
  for (const v of list.slice(0, 12)) {
    const nameRo = name(v?.nameRo), nameRu = name(v?.nameRu), nameEn = name(v?.nameEn);
    if (!nameRo && !nameRu && !nameEn) continue;
    let key = typeof v?.key === "string" && /^[a-z0-9-]{1,24}$/.test(v.key) ? v.key : `v-${randomUUID().slice(0, 8)}`;
    if (seen.has(key)) key = `v-${randomUUID().slice(0, 8)}`;
    seen.add(key);
    out.push({ key, nameRo, nameRu, nameEn });
  }
  return out.length ? out : null;
}
