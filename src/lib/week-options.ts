/** Loading per-week meal options (plain module so scripts can use it too). */
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { defaultWeekOptions, isBuiltin, type WeekOption } from "./meals";

function toOptions(rows: (typeof schema.weekOptions.$inferSelect)[]): WeekOption[] {
  let custom = 0;
  // Main courses first, then extras; each group in the order they were added.
  const sorted = [...rows].sort((a, b) => (a.kind === b.kind ? a.position - b.position : a.kind === "main" ? -1 : 1));
  return sorted.map((r) => ({
    key: r.key,
    kind: r.kind,
    nameRo: r.nameRo,
    nameRu: r.nameRu,
    nameEn: r.nameEn,
    price: r.price,
    colorIndex: isBuiltin(r.key) ? 0 : custom++,
  }));
}

/** The options offered in a week (the four defaults when the week was never customised). */
export async function getWeekOptions(weekStart: string): Promise<{ options: WeekOption[]; customized: boolean }> {
  const rows = await db
    .select()
    .from(schema.weekOptions)
    .where(eq(schema.weekOptions.weekStart, weekStart))
    .orderBy(asc(schema.weekOptions.position));
  return rows.length ? { options: toOptions(rows), customized: true } : { options: defaultWeekOptions(), customized: false };
}

export async function getWeekOptionsMap(weekStarts: string[]): Promise<Map<string, WeekOption[]>> {
  const rows = weekStarts.length
    ? await db
        .select()
        .from(schema.weekOptions)
        .where(inArray(schema.weekOptions.weekStart, weekStarts))
        .orderBy(asc(schema.weekOptions.position))
    : [];
  const out = new Map<string, WeekOption[]>();
  for (const w of weekStarts) {
    const mine = rows.filter((r) => r.weekStart === w);
    out.set(w, mine.length ? toOptions(mine) : defaultWeekOptions());
  }
  return out;
}

/** Turns a default week into explicit rows so it can be edited. */
export async function ensureCustomized(weekStart: string) {
  const { customized } = await getWeekOptions(weekStart);
  if (customized) return;
  await db
    .insert(schema.weekOptions)
    .values(defaultWeekOptions().map((o, i) => ({ weekStart, key: o.key, kind: o.kind, position: i })))
    .onConflictDoNothing();
}
