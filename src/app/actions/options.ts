"use server";
import { randomUUID } from "node:crypto";
import { and, eq, gte, inArray, lte, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { addDays, isMonday, workDays } from "@/lib/dates";
import { BUILTIN_KEYS, isBuiltin, type OptionKind } from "@/lib/meals";
import { ensureCustomized, getWeekOptions } from "@/lib/week-options";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";

export type OptionInput = { kind: OptionKind; nameRo: string; nameRu: string; nameEn: string; price: string };
type Res = { ok: true } | { ok: false; error: "forbidden" | "invalid" | "lastMain" | "nameRequired" } | { ok: false; confirm: number };

async function editor() {
  const me = await getCurrentUser();
  return me && (isStaff(me.role) || me.role === "caterer") ? me : null;
}

const clean = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 40) || null;
const price = (s: string) => {
  const n = Number(String(s).replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.min(10000, Math.round(n * 100) / 100);
};

function revalidate() {
  for (const p of ["/admin/menu", "/catering/menu", "/order", "/admin", "/catering", "/admin/reports"]) revalidatePath(p);
}

/** How many choices/extras in that week use an option. */
async function usage(weekStart: string, key: string) {
  const days = workDays(weekStart);
  const inWeek = (col: typeof schema.orders.date | typeof schema.orderExtras.date) => and(gte(col, days[0]), lte(col, days[4]));
  const a = await db.select({ u: schema.orders.userId }).from(schema.orders).where(and(inWeek(schema.orders.date), eq(schema.orders.choice, key)));
  const b = await db.select({ u: schema.orderExtras.userId }).from(schema.orderExtras).where(and(inWeek(schema.orderExtras.date), eq(schema.orderExtras.optionKey, key)));
  return a.length + b.length;
}

async function purge(weekStart: string, keys: string[]) {
  if (!keys.length) return;
  const days = workDays(weekStart);
  // People whose lunch is removed lose that day's extras too (an extra needs a lunch).
  const lost = await db
    .select({ userId: schema.orders.userId, date: schema.orders.date })
    .from(schema.orders)
    .where(and(inArray(schema.orders.date, days), inArray(schema.orders.choice, keys)));
  for (const l of lost)
    await db.delete(schema.orderExtras).where(and(eq(schema.orderExtras.userId, l.userId), eq(schema.orderExtras.date, l.date)));
  await db.delete(schema.orders).where(and(inArray(schema.orders.date, days), inArray(schema.orders.choice, keys)));
  await db.delete(schema.orderExtras).where(and(inArray(schema.orderExtras.date, days), inArray(schema.orderExtras.optionKey, keys)));
  const meals = await db.select().from(schema.meals).where(and(inArray(schema.meals.date, days), inArray(schema.meals.option, keys)));
  await db.delete(schema.meals).where(and(inArray(schema.meals.date, days), inArray(schema.meals.option, keys)));
  const imgs = meals.map((m) => m.imageId).filter((x): x is string => !!x);
  if (imgs.length) await db.delete(schema.images).where(inArray(schema.images.id, imgs));
}

export async function addOption(weekStart: string, input: OptionInput): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart) || !["main", "extra"].includes(input.kind)) return { ok: false, error: "invalid" };
  const names = { nameRo: clean(input.nameRo), nameRu: clean(input.nameRu), nameEn: clean(input.nameEn) };
  if (!names.nameRo && !names.nameRu && !names.nameEn) return { ok: false, error: "nameRequired" };
  await ensureCustomized(weekStart);
  const [{ pos }] = await db.select({ pos: max(schema.weekOptions.position) }).from(schema.weekOptions).where(eq(schema.weekOptions.weekStart, weekStart));
  const key = `x-${randomUUID().slice(0, 8)}`;
  await db.insert(schema.weekOptions).values({ weekStart, key, kind: input.kind, ...names, price: price(input.price), position: (pos ?? 0) + 1 });
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "added", kind: input.kind, name: names.nameRo || names.nameRu || names.nameEn }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

export async function updateOption(weekStart: string, key: string, input: Omit<OptionInput, "kind">): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart)) return { ok: false, error: "invalid" };
  const names = { nameRo: clean(input.nameRo), nameRu: clean(input.nameRu), nameEn: clean(input.nameEn) };
  if (!isBuiltin(key) && !names.nameRo && !names.nameRu && !names.nameEn) return { ok: false, error: "nameRequired" };
  await ensureCustomized(weekStart);
  await db
    .update(schema.weekOptions)
    .set({ ...names, price: price(input.price) })
    .where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, key)));
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "renamed", key, name: names.nameRo || names.nameRu || names.nameEn || key }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

export async function removeOption(weekStart: string, key: string, confirmed: boolean): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart)) return { ok: false, error: "invalid" };
  const { options } = await getWeekOptions(weekStart);
  const opt = options.find((o) => o.key === key);
  if (!opt) return { ok: false, error: "invalid" };
  if (opt.kind === "main" && options.filter((o) => o.kind === "main").length <= 1) return { ok: false, error: "lastMain" };
  const used = await usage(weekStart, key);
  if (used > 0 && !confirmed) return { ok: false, confirm: used };
  await ensureCustomized(weekStart);
  await purge(weekStart, [key]);
  await db.delete(schema.weekOptions).where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, key)));
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "removed", key, name: opt.nameRo || opt.nameRu || opt.nameEn || key, cleared: used }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

/** Uses the previous week's option list (names, extras, prices) for this week. Only for a week still on defaults. */
export async function copyOptionsFromPreviousWeek(weekStart: string): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart)) return { ok: false, error: "invalid" };
  const prev = await getWeekOptions(addDays(weekStart, -7));
  const cur = await getWeekOptions(weekStart);
  if (!prev.customized || cur.customized) return { ok: false, error: "invalid" };
  const removedBuiltins = cur.options.filter((o) => !prev.options.some((p) => p.key === o.key)).map((o) => o.key);
  await purge(weekStart, removedBuiltins);
  await db.insert(schema.weekOptions).values(
    prev.options.map((o, i) => ({ weekStart, key: o.key, kind: o.kind, nameRo: o.nameRo, nameRu: o.nameRu, nameEn: o.nameEn, price: o.price, position: i })),
  );
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "copied" }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

/** Back to the four standard options; added options (and choices for them) are removed. */
export async function resetOptions(weekStart: string, confirmed: boolean): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart)) return { ok: false, error: "invalid" };
  const { options } = await getWeekOptions(weekStart);
  const added = options.filter((o) => !isBuiltin(o.key)).map((o) => o.key);
  let used = 0;
  for (const k of added) used += await usage(weekStart, k);
  if (used > 0 && !confirmed) return { ok: false, confirm: used };
  await purge(weekStart, added);
  await db.delete(schema.weekOptions).where(eq(schema.weekOptions.weekStart, weekStart));
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "reset", cleared: used }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

/** Brings back a standard option (Standard, Obișnuit, Dietă, Post / Vegan) that was removed for this week. */
export async function restoreBuiltinOption(weekStart: string, key: string): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart) || !isBuiltin(key)) return { ok: false, error: "invalid" };
  const { options, customized } = await getWeekOptions(weekStart);
  if (!customized || options.some((o) => o.key === key)) return { ok: true };
  // Standard options sort back into their usual place (positions 0–3); added options come after.
  await db
    .insert(schema.weekOptions)
    .values({ weekStart, key, kind: "main", position: BUILTIN_KEYS.indexOf(key) })
    .onConflictDoNothing();
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "restored", key }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}
