"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isValidDate, mondayOf, weekdayIndex } from "@/lib/dates";
import { isChoice } from "@/lib/meals";
import { getWeekStatuses } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import type { Choice } from "@/lib/db/schema";

type Entry = { date: string; choice: Choice | null };
export type SaveResult = { ok: true } | { ok: false; error: "closed" | "invalid" | "auth" };

/** Employee saves their own choices. `choice: null` clears the day. */
export async function saveMyChoices(entries: Entry[]): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || !me.ordersMeals) return { ok: false, error: "auth" };
  const res = await writeChoices(me.id, me.id, entries, false);
  if (res.ok) {
    revalidatePath("/order");
    if (res.changes.length) await logActivity({ action: "order.changed", actor: me, details: { changes: res.changes }, ip: await clientIp() });
  }
  return res.ok ? { ok: true } : res;
}

/** Accounting changes anyone's choice, also after the deadline. */
export async function setChoiceForUser(userId: number, entries: Entry[]): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || me.role !== "accounting") return { ok: false, error: "auth" };
  const res = await writeChoices(userId, me.id, entries, true);
  if (res.ok) {
    revalidatePath("/admin");
    if (res.changes.length)
      await logActivity({ action: "order.override", actor: me, target: res.target, details: { changes: res.changes }, ip: await clientIp() });
  }
  return res.ok ? { ok: true } : res;
}

type Change = { date: string; from: Choice | null; to: Choice | null };
type WriteResult =
  | { ok: true; changes: Change[]; target: { id: number; firstName: string; lastName: string } }
  | { ok: false; error: "closed" | "invalid" | "auth" };

async function writeChoices(userId: number, actorId: number, entries: Entry[], ignoreDeadline: boolean): Promise<WriteResult> {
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
  const [target] = await db
    .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  if (!target) return { ok: false, error: "invalid" };
  const before = new Map(
    (await db.select().from(schema.orders).where(and(eq(schema.orders.userId, userId), inArray(schema.orders.date, dates)))).map((o) => [o.date, o.choice]),
  );
  const changes: Change[] = entries
    .map((e) => ({ date: e.date, from: before.get(e.date) ?? null, to: e.choice }))
    .filter((c) => c.from !== c.to);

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
  return { ok: true, changes, target };
}
