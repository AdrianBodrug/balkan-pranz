/** Loading per-week meal options (plain module so scripts can use it too). */
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { defaultWeekOptions, isBuiltin, type WeekOption } from "./meals";
import { getDefaultExtras, type DefaultExtra } from "./default-extras";
import { mondayOf, todayLocal } from "./dates";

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
    variants: r.variants ?? null,
    colorIndex: isBuiltin(r.key) ? 0 : custom++,
  }));
}

/**
 * A week that was never customised: the four standard options, plus the default extras (bread,
 * coffee …) from this week on. Past weeks keep only the four: the first time anybody orders an
 * extra or writes its menu, the week is saved as it is (ensureCustomized), so it never changes later.
 */
function defaultsFor(weekStart: string, extras: DefaultExtra[]): WeekOption[] {
  const mains = defaultWeekOptions();
  if (weekStart < mondayOf(todayLocal())) return mains;
  return [...mains, ...extras.map((x, i) => ({ ...x, kind: "extra" as const, colorIndex: i }))];
}

/** The options offered in a week (the defaults when the week was never customised). */
export async function getWeekOptions(weekStart: string): Promise<{ options: WeekOption[]; customized: boolean }> {
  const rows = await db
    .select()
    .from(schema.weekOptions)
    .where(eq(schema.weekOptions.weekStart, weekStart))
    .orderBy(asc(schema.weekOptions.position));
  return rows.length ? { options: toOptions(rows), customized: true } : { options: defaultsFor(weekStart, await getDefaultExtras()), customized: false };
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
  let extras: DefaultExtra[] | null = null;
  for (const w of weekStarts) {
    const mine = rows.filter((r) => r.weekStart === w);
    if (mine.length) out.set(w, toOptions(mine));
    else out.set(w, defaultsFor(w, (extras ??= await getDefaultExtras())));
  }
  return out;
}

/** Turns a default week into explicit rows (as it looks right now) so it can be edited or used. */
export async function ensureCustomized(weekStart: string) {
  const { options, customized } = await getWeekOptions(weekStart);
  if (customized) return;
  await db
    .insert(schema.weekOptions)
    .values(
      options.map((o, i) => ({
        weekStart,
        key: o.key,
        kind: o.kind,
        nameRo: isBuiltin(o.key) ? null : o.nameRo,
        nameRu: isBuiltin(o.key) ? null : o.nameRu,
        nameEn: isBuiltin(o.key) ? null : o.nameEn,
        price: o.price,
        variants: o.variants ?? null,
        position: i,
      })),
    )
    .onConflictDoNothing();
}
