"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { addDays, isMonday, isValidDate, mondayOf, weekdayIndex, workDays } from "@/lib/dates";
import { getOrders } from "@/lib/data";
import { ABSENT, isBuiltin, type WeekOption } from "@/lib/meals";
import { getWeekOptionsMap } from "@/lib/week-options";
import { getWeekStatuses } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { ensureHolidays } from "@/lib/holidays";
import type { Choice } from "@/lib/db/schema";

type Entry = { date: string; choice: Choice | null };
export type SaveResult = { ok: true } | { ok: false; error: "closed" | "invalid" | "auth" | "needsLunch" };
type Person = { id: number; firstName: string; lastName: string };

/** Names of added (non built-in) options, stored with log entries so they stay readable. */
function labelsFor(keys: (string | null)[], opts: WeekOption[]) {
  const out: Record<string, string> = {};
  for (const k of keys) {
    if (!k || isBuiltin(k) || k === ABSENT) continue;
    const o = opts.find((x) => x.key === k);
    if (o) out[k] = o.nameRo || o.nameRu || o.nameEn || k;
  }
  return out;
}

/** Employee saves their own choices. `choice: null` clears the day. */
export async function saveMyChoices(entries: Entry[]): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || !me.ordersMeals) return { ok: false, error: "auth" };
  const res = await writeChoices(me.id, me.id, entries, false);
  if (res.ok) {
    revalidatePath("/order");
    if (res.changes.length)
      await logActivity({ action: "order.changed", actor: me, details: { changes: res.changes, labels: res.labels }, ip: await clientIp() });
  }
  return res.ok ? { ok: true } : res;
}

/** Accounting changes anyone's choice, also after the deadline. */
export async function setChoiceForUser(userId: number, entries: Entry[]): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || !isStaff(me.role)) return { ok: false, error: "auth" };
  const res = await writeChoices(userId, me.id, entries, true);
  if (res.ok) {
    revalidatePath("/admin");
    if (res.changes.length)
      await logActivity({ action: "order.override", actor: me, target: res.target, details: { changes: res.changes, labels: res.labels }, ip: await clientIp() });
  }
  return res.ok ? { ok: true } : res;
}

export type RepeatResult =
  | { ok: true; choices: Record<string, Choice>; extras: Record<string, string[]>; copied: number; skipped: number }
  | { ok: false; error: "closed" | "invalid" | "auth" | "empty" };

/** Copies the employee's own choices (and extras) from the week before onto `week`, day by day. */
export async function repeatLastWeek(week: string): Promise<RepeatResult> {
  const me = await getCurrentUser();
  if (!me || !me.ordersMeals) return { ok: false, error: "auth" };
  if (!isMonday(week)) return { ok: false, error: "invalid" };
  const prev = addDays(week, -7);
  const last = (await getOrders(prev, addDays(prev, 4), me.id)).get(me.id) ?? {};
  const days = workDays(week);
  await ensureHolidays();
  const closed = new Set((await db.select().from(schema.closedDays).where(inArray(schema.closedDays.date, days))).map((c) => c.date));
  const opts = (await getWeekOptionsMap([week])).get(week)!;
  const mains = new Set(opts.filter((o) => o.kind === "main").map((o) => o.key));
  const extraKeys = new Set(opts.filter((o) => o.kind === "extra").map((o) => o.key));

  const entries: Entry[] = [];
  const extras: Record<string, string[]> = {};
  let skipped = 0;
  days.forEach((date, i) => {
    const src = last[workDays(prev)[i]];
    if (!src || closed.has(date)) return;
    if (src.choice !== ABSENT && !mains.has(src.choice)) {
      skipped++;
      return;
    }
    entries.push({ date, choice: src.choice });
    extras[date] = src.choice === ABSENT ? [] : (src.extras ?? []).filter((k) => extraKeys.has(k));
  });
  if (!entries.length) return { ok: false, error: "empty" };

  const res = await writeChoices(me.id, me.id, entries, false);
  if (!res.ok) return res;
  for (const e of entries) {
    await db.delete(schema.orderExtras).where(and(eq(schema.orderExtras.userId, me.id), eq(schema.orderExtras.date, e.date)));
    const keys = extras[e.date];
    if (keys.length) await db.insert(schema.orderExtras).values(keys.map((optionKey) => ({ userId: me.id, date: e.date, optionKey })));
  }
  revalidatePath("/order");
  if (res.changes.length)
    await logActivity({ action: "order.changed", actor: me, details: { changes: res.changes, labels: res.labels, repeated: true }, ip: await clientIp() });
  return {
    ok: true,
    choices: Object.fromEntries(entries.map((e) => [e.date, e.choice!])),
    extras,
    copied: entries.length,
    skipped,
  };
}

/** Employee ticks/unticks an extra (e.g. dessert) for a day. */
export async function saveMyExtra(date: string, key: string, on: boolean): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || !me.ordersMeals) return { ok: false, error: "auth" };
  const res = await writeExtra(me, me.id, date, key, on, false);
  if (res.ok) revalidatePath("/order");
  return res;
}

/** Accounting ticks/unticks an extra for someone, also after the deadline. */
export async function setExtraForUser(userId: number, date: string, key: string, on: boolean): Promise<SaveResult> {
  const me = await getCurrentUser();
  if (!me || !isStaff(me.role)) return { ok: false, error: "auth" };
  const [target] = await db
    .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  if (!target) return { ok: false, error: "invalid" };
  const res = await writeExtra(target, me.id, date, key, on, true, me);
  if (res.ok) revalidatePath("/admin");
  return res;
}

async function checkDates(dates: string[], ignoreDeadline: boolean): Promise<SaveResult> {
  for (const d of dates) if (!isValidDate(d) || weekdayIndex(d) > 4) return { ok: false, error: "invalid" };
  await ensureHolidays();
  const closed = await db.select().from(schema.closedDays).where(inArray(schema.closedDays.date, dates));
  if (closed.length) return { ok: false, error: "closed" };
  if (!ignoreDeadline) {
    const statuses = await getWeekStatuses([...new Set(dates.map(mondayOf))]);
    if ([...statuses.values()].some((s) => !s.open)) return { ok: false, error: "closed" };
  }
  return { ok: true };
}

async function writeExtra(person: Person, actorId: number, date: string, key: string, on: boolean, ignoreDeadline: boolean, actor?: Person) {
  const ok = await checkDates([date], ignoreDeadline);
  if (!ok.ok) return ok;
  const opts = (await getWeekOptionsMap([mondayOf(date)])).get(mondayOf(date))!;
  const opt = opts.find((o) => o.key === key && o.kind === "extra");
  if (!opt) return { ok: false as const, error: "invalid" as const };
  const where = and(eq(schema.orderExtras.userId, person.id), eq(schema.orderExtras.date, date), eq(schema.orderExtras.optionKey, key));
  if (on) {
    const [main] = await db.select().from(schema.orders).where(and(eq(schema.orders.userId, person.id), eq(schema.orders.date, date)));
    if (!main || main.choice === ABSENT) return { ok: false as const, error: "needsLunch" as const };
    await db
      .insert(schema.orderExtras)
      .values({ userId: person.id, date, optionKey: key, updatedBy: actorId === person.id ? null : actorId })
      .onConflictDoNothing();
  } else {
    await db.delete(schema.orderExtras).where(where);
  }
  await logActivity({
    action: "order.extra",
    actor: actor ?? person,
    target: actor ? person : null,
    details: { date, key, on, labels: labelsFor([key], opts) },
    ip: await clientIp(),
  });
  return { ok: true as const };
}

type Change = { date: string; from: Choice | null; to: Choice | null };
type WriteResult =
  | { ok: true; changes: Change[]; labels: Record<string, string>; target: Person }
  | { ok: false; error: "closed" | "invalid" | "auth" };

async function writeChoices(userId: number, actorId: number, entries: Entry[], ignoreDeadline: boolean): Promise<WriteResult> {
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 31) return { ok: false, error: "invalid" };
  const dates = entries.map((e) => e.date);
  const check = await checkDates(dates, ignoreDeadline);
  if (!check.ok) return check as WriteResult;
  // Each choice must be one of that week's main options (or "absent").
  const optsByWeek = await getWeekOptionsMap([...new Set(dates.map(mondayOf))]);
  for (const e of entries) {
    if (e.choice === null || e.choice === ABSENT) continue;
    const opts = optsByWeek.get(mondayOf(e.date))!;
    if (!opts.some((o) => o.key === e.choice && o.kind === "main")) return { ok: false, error: "invalid" };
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
    if (e.choice === null || e.choice === ABSENT) {
      // No lunch that day → no extras either.
      await db.delete(schema.orderExtras).where(and(eq(schema.orderExtras.userId, userId), eq(schema.orderExtras.date, e.date)));
    }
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
  const allOpts = [...optsByWeek.values()].flat();
  return { ok: true, changes, labels: labelsFor(changes.flatMap((c) => [c.from, c.to]), allOpts), target };
}
