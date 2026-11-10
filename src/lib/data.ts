import "server-only";
import { and, asc, eq, exists, gte, inArray, lte, or } from "drizzle-orm";
import { db, schema } from "./db";
import type { Choice, Dish, MealOption } from "./db/schema";
import { workDays } from "./dates";
import { ensureHolidays } from "./holidays";

export type MealInfo = { dishes: Dish[]; noteRo: string | null; noteRu: string | null; noteEn: string | null; imageId: string | null; updatedAt: string };
export type DayMenu = { date: string; closed: string | null; meals: Partial<Record<MealOption, MealInfo>> };

export async function getWeekMenu(weekStart: string): Promise<DayMenu[]> {
  const days = workDays(weekStart);
  await ensureHolidays();
  const [meals, closed] = await Promise.all([
    db.select().from(schema.meals).where(and(gte(schema.meals.date, days[0]), lte(schema.meals.date, days[4]))),
    db.select().from(schema.closedDays).where(inArray(schema.closedDays.date, days)),
  ]);
  const closedMap = new Map(closed.map((c) => [c.date, c.label]));
  return days.map((date) => {
    const m: DayMenu["meals"] = {};
    for (const row of meals.filter((r) => r.date === date)) {
      m[row.option] = { dishes: row.dishes, noteRo: row.noteRo, noteRu: row.noteRu, noteEn: row.noteEn, imageId: row.imageId, updatedAt: row.updatedAt.toISOString() };
    }
    return { date, closed: closedMap.has(date) ? closedMap.get(date) || "—" : null, meals: m };
  });
}

/** A day's main choice plus any opted-in extras. */
export type OrderCell = { choice: Choice; byOther: boolean; extras?: string[]; /** extra key → chosen type */ variants?: Record<string, string> };

/** Orders for a date range keyed by userId → date. */
export async function getOrders(from: string, to: string, userId?: number) {
  const rows = await db
    .select()
    .from(schema.orders)
    .where(
      and(
        gte(schema.orders.date, from),
        lte(schema.orders.date, to),
        userId ? eq(schema.orders.userId, userId) : undefined,
      ),
    );
  const extras = await db
    .select()
    .from(schema.orderExtras)
    .where(
      and(
        gte(schema.orderExtras.date, from),
        lte(schema.orderExtras.date, to),
        userId ? eq(schema.orderExtras.userId, userId) : undefined,
      ),
    );
  const map = new Map<number, Record<string, OrderCell>>();
  for (const r of rows) {
    const m = map.get(r.userId) ?? {};
    m[r.date] = { choice: r.choice, byOther: r.updatedBy !== null && r.updatedBy !== r.userId, extras: [] };
    map.set(r.userId, m);
  }
  for (const x of extras) {
    const cell = map.get(x.userId)?.[x.date];
    if (cell) {
      cell.extras!.push(x.optionKey);
      if (x.variant) (cell.variants ??= {})[x.optionKey] = x.variant;
    }
  }
  return map;
}

/** Active lunch participants, plus anyone with recorded choices when building a report. */
export async function getEaters(period?: { from: string; to: string }) {
  const activeEater = and(
    eq(schema.users.active, true),
    eq(schema.users.ordersMeals, true),
    inArray(schema.users.role, ["employee", "accounting", "admin"]),
  );
  const recorded = period && exists(
    db.select({ id: schema.orders.userId }).from(schema.orders).where(and(
      eq(schema.orders.userId, schema.users.id),
      gte(schema.orders.date, period.from),
      lte(schema.orders.date, period.to),
    )),
  );
  return db
    .select({
      id: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      department: schema.users.department,
      dietNote: schema.users.dietNote,
      dietRestrictions: schema.users.dietRestrictions,
    })
    .from(schema.users)
    .where(or(activeEater, recorded))
    .orderBy(asc(schema.users.lastName), asc(schema.users.firstName))
    .then((rows) => rows.sort((a, b) => collator.compare(fullName(a), fullName(b))));
}

const collator = new Intl.Collator("ro", { sensitivity: "base" });

export function fullName(u: { firstName: string; lastName: string }) {
  return `${u.lastName} ${u.firstName}`.trim();
}
