/** What hangs off a week's meal option: choices, extras, guest meals, menu entries and photos. Plain module. */
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db, schema, type DB } from "./db";
import { workDays } from "./dates";

/** How many choices/extras in that week use an option. */
export async function optionUsage(weekStart: string, key: string) {
  const days = workDays(weekStart);
  const inWeek = (col: typeof schema.orders.date | typeof schema.orderExtras.date | typeof schema.guestMeals.date) => and(gte(col, days[0]), lte(col, days[4]));
  const a = await db.select({ u: schema.orders.userId }).from(schema.orders).where(and(inWeek(schema.orders.date), eq(schema.orders.choice, key)));
  const b = await db.select({ u: schema.orderExtras.userId }).from(schema.orderExtras).where(and(inWeek(schema.orderExtras.date), eq(schema.orderExtras.optionKey, key)));
  const c = await db
    .select({ q: schema.guestMeals.quantity })
    .from(schema.guestMeals)
    .where(and(inWeek(schema.guestMeals.date), eq(schema.guestMeals.choice, key)));
  return a.length + b.length + c.reduce((x, g) => x + g.q, 0);
}

export async function purgeOptions(weekStart: string, keys: string[]) {
  await purgeOptionsForDates(workDays(weekStart), keys);
}

export async function purgeOptionsForDates(days: string[], keys: string[], conn: DB = db) {
  if (!keys.length) return;
  // People whose lunch is removed lose that day's extras too (an extra needs a lunch).
  const lost = await conn
    .select({ userId: schema.orders.userId, date: schema.orders.date })
    .from(schema.orders)
    .where(and(inArray(schema.orders.date, days), inArray(schema.orders.choice, keys)));
  for (const l of lost)
    await conn.delete(schema.orderExtras).where(and(eq(schema.orderExtras.userId, l.userId), eq(schema.orderExtras.date, l.date)));
  await conn.delete(schema.orders).where(and(inArray(schema.orders.date, days), inArray(schema.orders.choice, keys)));
  await conn.delete(schema.orderExtras).where(and(inArray(schema.orderExtras.date, days), inArray(schema.orderExtras.optionKey, keys)));
  await conn.delete(schema.guestMeals).where(and(inArray(schema.guestMeals.date, days), inArray(schema.guestMeals.choice, keys)));
  const meals = await conn.select().from(schema.meals).where(and(inArray(schema.meals.date, days), inArray(schema.meals.option, keys)));
  await conn.delete(schema.meals).where(and(inArray(schema.meals.date, days), inArray(schema.meals.option, keys)));
  const imgs = meals.map((m) => m.imageId).filter((x): x is string => !!x);
  if (imgs.length) await conn.delete(schema.images).where(inArray(schema.images.id, imgs));
}
