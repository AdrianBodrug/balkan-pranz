"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isValidDate, mondayOf, weekdayIndex } from "@/lib/dates";
import { isChoice } from "@/lib/meals";
import { getWeekStatuses } from "@/lib/settings";
import type { Choice } from "@/lib/db/schema";

type Entry = { date: string; choice: Choice | null };
export type SaveResult = { ok: true } | { ok: false; error: "closed" | "invalid" | "auth" };

/** Employee saves their own choices. `choice: null` clears the day. */
export async function saveMyChoices(entries: Entry[]): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || !me.ordersMeals) return { ok: false, error: "auth" };
  const res = await writeChoices(me.id, me.id, entries, false);
  if (res.ok) revalidatePath("/order");
  return res;
}

/** Accounting changes anyone's choice, also after the deadline. */
export async function setChoiceForUser(userId: number, entries: Entry[]): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || me.role !== "accounting") return { ok: false, error: "auth" };
  const res = await writeChoices(userId, me.id, entries, true);
  if (res.ok) revalidatePath("/admin");
  return res;
}

async function writeChoices(userId: number, actorId: number, entries: Entry[], ignoreDeadline: boolean): Promise<SaveResult> {
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 31) return { ok: false, error: "invalid" };
  for (const e of entries) {
    if (!isValidDate(e.date) || weekdayIndex(e.date) > 4) return { ok: false, error: "invalid" };
    if (e.choice !== null && !isChoice(e.choice)) return { ok: false, error: "invalid" };
  }
  const dates = entries.map((e) => e.date);
  const closed = await db.select().from(schema.closedDays).where(inArray(schema.closedDays.date, dates));
  if (closed.length) return { ok: false, error: "closed" };
  if (!ignoreDeadline) {
    const statuses = await getWeekStatuses([...new Set(dates.map(mondayOf))]);
    if ([...statuses.values()].some((s) => !s.open)) return { ok: false, error: "closed" };
  }
  const [target] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId));
  if (!target) return { ok: false, error: "invalid" };

  for (const e of entries) {
    if (e.choice === null) {
      await db.delete(schema.orders).where(and(eq(schema.orders.userId, userId), eq(schema.orders.date, e.date)));
    } else {
      const values = { choice: e.choice, updatedAt: new Date(), updatedBy: actorId === userId ? null : actorId };
      await db
        .insert(schema.orders)
        .values({ userId, date: e.date, ...values })
        .onConflictDoUpdate({ target: [schema.orders.userId, schema.orders.date], set: values });
    }
  }
  return { ok: true };
}
