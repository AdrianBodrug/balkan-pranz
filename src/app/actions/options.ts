"use server";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { addDays, isMonday, isValidDate, mondayOf, weekdayIndex, workDays } from "@/lib/dates";
import { BUILTIN_KEYS, isBuiltin, isMealAccent, isOfferedOn } from "@/lib/meals";
import { ensureCustomized, getWeekOptions } from "@/lib/week-options";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { cleanVariants, type VariantInput } from "@/lib/variants";
import { optionUsage as usage, purgeOptions as purge, purgeOptionsForDates } from "@/lib/option-data";
import { ensureHolidays } from "@/lib/holidays";

export type OptionInput = { nameRo: string; nameRu: string; nameEn: string; price: string; variants?: VariantInput[] };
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

async function isOpenWorkday(date: string) {
  if (!isValidDate(date) || weekdayIndex(date) > 4) return false;
  await ensureHolidays();
  const [closed] = await db.select().from(schema.closedDays).where(eq(schema.closedDays.date, date));
  return !closed;
}

export async function addOption(date: string, input: OptionInput): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!(await isOpenWorkday(date))) return { ok: false, error: "invalid" };
  const weekStart = mondayOf(date);
  const names = { nameRo: clean(input.nameRo), nameRu: clean(input.nameRu), nameEn: clean(input.nameEn) };
  if (!names.nameRo && !names.nameRu && !names.nameEn) return { ok: false, error: "nameRequired" };
  await ensureCustomized(weekStart);
  const [{ pos }] = await db.select({ pos: max(schema.weekOptions.position) }).from(schema.weekOptions).where(eq(schema.weekOptions.weekStart, weekStart));
  const key = `x-${randomUUID().slice(0, 8)}`;
  await db.insert(schema.weekOptions).values({ weekStart, key, kind: "main", ...names, price: price(input.price), weekdays: [weekdayIndex(date)], position: (pos ?? 0) + 1 });
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, date, change: "added", kind: "main", name: names.nameRo || names.nameRu || names.nameEn }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

export async function updateOption(weekStart: string, key: string, input: OptionInput | (Pick<OptionInput, "nameRo" | "nameRu" | "nameEn"> & { accent: string | null })): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart)) return { ok: false, error: "invalid" };
  const names = { nameRo: clean(input.nameRo), nameRu: clean(input.nameRu), nameEn: clean(input.nameEn) };
  if (!isBuiltin(key) && !names.nameRo && !names.nameRu && !names.nameEn) return { ok: false, error: "nameRequired" };
  await ensureCustomized(weekStart);
  const [cur] = await db.select().from(schema.weekOptions).where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, key)));
  if (!cur) return { ok: false, error: "invalid" };
  if ("accent" in input) {
    if (input.accent !== null && !isMealAccent(input.accent)) return { ok: false, error: "invalid" };
    const [updated] = await db.update(schema.weekOptions)
      .set({ ...names, accent: input.accent })
      .where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, key)))
      .returning({ key: schema.weekOptions.key });
    if (!updated) return { ok: false, error: "invalid" };
    await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "renamed", key, name: names.nameRo || names.nameRu || names.nameEn || key }, ip: await clientIp() });
    revalidate();
    return { ok: true };
  }
  const variants = cur.kind === "extra" ? cleanVariants(input.variants) : null;
  await db
    .update(schema.weekOptions)
    .set({ ...names, price: price(input.price), variants })
    .where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, key)));
  // Choices of a type that no longer exists keep the extra but lose the type.
  const gone = (cur.variants ?? []).map((v) => v.key).filter((k) => !(variants ?? []).some((v) => v.key === k));
  if (gone.length) {
    const days = workDays(weekStart);
    await db
      .update(schema.orderExtras)
      .set({ variant: null })
      .where(and(inArray(schema.orderExtras.date, days), eq(schema.orderExtras.optionKey, key), inArray(schema.orderExtras.variant, gone)));
  }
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
  if (opt.kind === "main" && workDays(weekStart).some((date) =>
    isOfferedOn(opt, date) && !options.some((o) => o.key !== key && o.kind === "main" && isOfferedOn(o, date)),
  )) return { ok: false, error: "lastMain" };
  const used = await usage(weekStart, key);
  if (used > 0 && !confirmed) return { ok: false, confirm: used };
  await ensureCustomized(weekStart);
  await purge(weekStart, [key]);
  await db.delete(schema.weekOptions).where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, key)));
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "removed", key, name: opt.nameRo || opt.nameRu || opt.nameEn || key, cleared: used }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

/** Removes the option and its orders only on the confirmed date. */
export async function removeDayOption(date: string, key: string): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isValidDate(date) || weekdayIndex(date) > 4) return { ok: false, error: "invalid" };
  const weekStart = mondayOf(date);
  const weekWhere = eq(schema.weekOptions.weekStart, weekStart);
  await ensureCustomized(weekStart);
  const result = await db.transaction(async (tx) => {
    const options = await tx.select().from(schema.weekOptions).where(weekWhere).orderBy(schema.weekOptions.key).for("update");
    const option = options.find((o) => o.key === key && isOfferedOn(o, date));
    if (!option) return { ok: false as const, error: "invalid" as const };
    if (option.kind === "main" && !options.some((o) => o.key !== key && o.kind === "main" && isOfferedOn(o, date))) {
      return { ok: false as const, error: "lastMain" as const };
    }
    const remaining = (option.weekdays ?? [0, 1, 2, 3, 4]).filter((day) => day !== weekdayIndex(date));
    const where = and(weekWhere, eq(schema.weekOptions.key, key));
    await purgeOptionsForDates([date], [key], tx);
    if (remaining.length) await tx.update(schema.weekOptions).set({ weekdays: remaining }).where(where);
    else await tx.delete(schema.weekOptions).where(where);
    return { ok: true as const, name: option.nameRo || option.nameRu || option.nameEn || key };
  });
  if (!result.ok) return result;
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, date, change: "removed", key, name: result.name }, ip: await clientIp() });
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
    prev.options.map((o, i) => ({ weekStart, key: o.key, kind: o.kind, nameRo: o.nameRo, nameRu: o.nameRu, nameEn: o.nameEn, price: o.price, variants: o.variants ?? null, weekdays: o.weekdays ?? null, accent: o.accent ?? null, position: i })),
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
  await db.transaction(async (tx) => {
    await purgeOptionsForDates(workDays(weekStart), added, tx);
    await tx.delete(schema.weekOptions).where(eq(schema.weekOptions.weekStart, weekStart));
  });
  await logActivity({ action: "menu.options", actor: me, details: { weekStart, change: "reset", cleared: used }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}

/** Adds bread and its standard types to the selected day on request. */
export async function addBread(date: string): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!(await isOpenWorkday(date))) return { ok: false, error: "invalid" };
  const weekStart = mondayOf(date);
  const weekday = weekdayIndex(date);
  await ensureCustomized(weekStart);
  const [{ pos }] = await db.select({ pos: max(schema.weekOptions.position) }).from(schema.weekOptions).where(eq(schema.weekOptions.weekStart, weekStart));
  const [added] = await db
    .insert(schema.weekOptions)
    .values({
      weekStart,
      key: "bread",
      kind: "extra",
      nameRo: "Pâine",
      nameRu: "Хлеб",
      nameEn: "Bread",
      weekdays: [weekday],
      variants: [
        { key: "white", nameRo: "Albă", nameRu: "Белый", nameEn: "White" },
        { key: "wholegrain", nameRo: "Integrală", nameRu: "Цельнозерновой", nameEn: "Wholegrain" },
        { key: "black", nameRo: "Neagră", nameRu: "Чёрный", nameEn: "Black" },
      ],
      position: (pos ?? 0) + 1,
    })
    .onConflictDoUpdate({
      target: [schema.weekOptions.weekStart, schema.weekOptions.key],
      set: { weekdays: sql`array_append(${schema.weekOptions.weekdays}, ${weekday})` },
      setWhere: sql`${schema.weekOptions.weekdays} is not null and not (${weekday} = any(${schema.weekOptions.weekdays}))`,
    })
    .returning({ key: schema.weekOptions.key });
  if (added) await logActivity({ action: "menu.options", actor: me, details: { weekStart, date, change: "added", kind: "extra", name: "Pâine" }, ip: await clientIp() });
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
