/**
 * Extras offered every week unless a week has its own list (e.g. bread with a choice of type, and
 * coffee). Kept in Settings and edited by catering and accounting. Plain module (scripts use it too).
 */
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import type { OptionVariant } from "./db/schema";

export type DefaultExtra = {
  key: string;
  nameRo: string | null;
  nameRu: string | null;
  nameEn: string | null;
  price: number | null;
  variants: OptionVariant[] | null;
};

const KEY = "defaultExtras";

export const STARTER_EXTRAS: DefaultExtra[] = [
  {
    key: "bread",
    nameRo: "Pâine",
    nameRu: "Хлеб",
    nameEn: "Bread",
    price: null,
    variants: [
      { key: "white", nameRo: "Albă", nameRu: "Белый", nameEn: "White" },
      { key: "wholegrain", nameRo: "Integrală", nameRu: "Цельнозерновой", nameEn: "Wholegrain" },
      { key: "black", nameRo: "Neagră", nameRu: "Чёрный", nameEn: "Black" },
    ],
  },
  { key: "coffee", nameRo: "Cafea", nameRu: "Кофе", nameEn: "Coffee", price: null, variants: null },
];

export async function getDefaultExtras(): Promise<DefaultExtra[]> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, KEY));
  return Array.isArray(row?.value) ? (row.value as DefaultExtra[]) : STARTER_EXTRAS;
}

export async function saveDefaultExtras(list: DefaultExtra[]) {
  await db
    .insert(schema.settings)
    .values({ key: KEY, value: list })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: list } });
}
