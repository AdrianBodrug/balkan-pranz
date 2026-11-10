"use server";
import { randomUUID } from "node:crypto";
import { and, eq, gte, inArray, lte, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import type { TemplateData } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { addDays, isMonday, weekdayIndex, workDays } from "@/lib/dates";
import { isBuiltin, isOfferedOn } from "@/lib/meals";
import { ensureCustomized, getWeekOptions } from "@/lib/week-options";
import { optionUsage, purgeOptions } from "@/lib/option-data";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";

type Res = { ok: true; meals?: number } | { ok: false; error: "forbidden" | "invalid" | "nameRequired" | "empty" };

async function editor() {
  const me = await getCurrentUser();
  return me && (isStaff(me.role) || me.role === "caterer") ? me : null;
}

function revalidate() {
  for (const p of ["/admin/menu", "/catering/menu", "/order", "/admin", "/catering"]) revalidatePath(p);
}

/** Copies a photo so a template and a week never share (and delete) the same image. */
async function copyImage(id: string | null): Promise<string | null> {
  if (!id) return null;
  const [img] = await db.select().from(schema.images).where(eq(schema.images.id, id));
  if (!img) return null;
  const newId = randomUUID();
  await db.insert(schema.images).values({ id: newId, mime: img.mime, data: img.data });
  return newId;
}

/** Saves a week's menu (dishes, notes, photos and, if changed, its options) under a name. */
export async function saveTemplate(weekStart: string, name: string): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  if (!isMonday(weekStart)) return { ok: false, error: "invalid" };
  const clean = String(name ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) return { ok: false, error: "nameRequired" };
  const days = workDays(weekStart);
  const [{ options, customized }, meals] = await Promise.all([
    getWeekOptions(weekStart),
    db.select().from(schema.meals).where(and(gte(schema.meals.date, days[0]), lte(schema.meals.date, days[4]))),
  ]);
  const offered = new Map(options.map((o) => [o.key, o]));
  const kept = meals.filter((m) => {
    const option = offered.get(m.option);
    return option && isOfferedOn(option, m.date) && (m.dishes.length > 0 || m.noteRo || m.noteRu || m.imageId);
  });
  if (!kept.length) return { ok: false, error: "empty" };
  const data: TemplateData = {
    options: customized ? options.map(({ key, kind, nameRo, nameRu, nameEn, price, variants, weekdays, accent }) => ({ key, kind, nameRo, nameRu, nameEn, price, variants: variants ?? null, weekdays: weekdays ?? null, accent: accent ?? null })) : null,
    meals: [],
  };
  for (const m of kept)
    data.meals.push({ weekday: weekdayIndex(m.date), option: m.option, dishes: m.dishes, noteRo: m.noteRo, noteRu: m.noteRu, imageId: await copyImage(m.imageId) });
  await db.insert(schema.menuTemplates).values({ name: clean, data, createdBy: me.id });
  await logActivity({ action: "menu.template_saved", actor: me, details: { name: clean, weekStart, meals: kept.length }, ip: await clientIp() });
  revalidate();
  return { ok: true, meals: kept.length };
}

/**
 * Fills a week from a template. Options the template has are added (or renamed to match); a
 * standard option the template doesn't have is removed only if nobody chose it yet. Menu entries
 * for the template's days are replaced; other days are left alone. Closed days are skipped.
 */
export async function applyTemplate(id: number, weekStarts: string[]): Promise<Res & { weeks?: number }> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  const weeks = [...new Set(Array.isArray(weekStarts) ? weekStarts : [])].filter((w) => typeof w === "string" && isMonday(w)).slice(0, 12);
  if (!weeks.length) return { ok: false, error: "invalid" };
  const [tpl] = await db.select().from(schema.menuTemplates).where(eq(schema.menuTemplates.id, Number(id)));
  if (!tpl) return { ok: false, error: "invalid" };
  let total = 0;
  for (const w of weeks) total += await applyToWeek(tpl.data, w);
  await logActivity({ action: "menu.template_applied", actor: me, details: { name: tpl.name, weekStart: weeks[0], weeks, meals: total }, ip: await clientIp() });
  revalidate();
  return { ok: true, meals: total, weeks: weeks.length };
}

async function applyToWeek(data: TemplateData, weekStart: string): Promise<number> {

  if (data.options) {
    await ensureCustomized(weekStart);
    const { options: cur } = await getWeekOptions(weekStart);
    const [{ pos }] = await db.select({ pos: max(schema.weekOptions.position) }).from(schema.weekOptions).where(eq(schema.weekOptions.weekStart, weekStart));
    let next = (pos ?? 0) + 1;
    for (const o of data.options) {
      const names = { nameRo: o.nameRo, nameRu: o.nameRu, nameEn: o.nameEn, price: o.price, accent: o.accent ?? null, variants: o.kind === "extra" ? (o.variants ?? null) : null };
      const existing = cur.find((c) => c.key === o.key);
      if (existing) {
        // Applying a template may expand availability. Keep days already offered by the target week.
        const weekdays = existing.weekdays && o.weekdays ? [...new Set([...existing.weekdays, ...o.weekdays])] : null;
        await db.update(schema.weekOptions).set({ ...names, weekdays }).where(and(eq(schema.weekOptions.weekStart, weekStart), eq(schema.weekOptions.key, o.key)));
      } else {
        await db.insert(schema.weekOptions).values({ weekStart, key: o.key, kind: o.kind, ...names, weekdays: o.weekdays ?? null, position: next++ });
      }
    }
    const unwanted = cur.filter((c) => isBuiltin(c.key) && !data.options!.some((o) => o.key === c.key)).map((c) => c.key);
    const unused: string[] = [];
    for (const k of unwanted) if ((await optionUsage(weekStart, k)) === 0) unused.push(k);
    // Never leave a week without a main course.
    const mainsLeft = (await getWeekOptions(weekStart)).options.filter((o) => o.kind === "main" && !unused.includes(o.key));
    if (unused.length && workDays(weekStart).every((date) => mainsLeft.some((o) => isOfferedOn(o, date)))) {
      await purgeOptions(weekStart, unused);
      await db.delete(schema.weekOptions).where(and(eq(schema.weekOptions.weekStart, weekStart), inArray(schema.weekOptions.key, unused)));
    }
  }

  const days = workDays(weekStart);
  const offered = new Map((await getWeekOptions(weekStart)).options.map((o) => [o.key, o]));
  const closed = new Set((await db.select().from(schema.closedDays).where(inArray(schema.closedDays.date, days))).map((c) => c.date));
  let written = 0;
  for (const m of data.meals) {
    const date = addDays(weekStart, m.weekday);
    const option = offered.get(m.option);
    if (m.weekday > 4 || closed.has(date) || !option || !isOfferedOn(option, date)) continue;
    const [old] = await db.select().from(schema.meals).where(and(eq(schema.meals.date, date), eq(schema.meals.option, m.option)));
    const imageId = await copyImage(m.imageId);
    const values = { dishes: m.dishes, noteRo: m.noteRo, noteRu: m.noteRu, imageId, updatedAt: new Date() };
    await db
      .insert(schema.meals)
      .values({ date, option: m.option, ...values })
      .onConflictDoUpdate({ target: [schema.meals.date, schema.meals.option], set: values });
    if (old?.imageId) await db.delete(schema.images).where(eq(schema.images.id, old.imageId));
    written++;
  }
  return written;
}

export async function deleteTemplate(id: number): Promise<Res> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  const [tpl] = await db.delete(schema.menuTemplates).where(eq(schema.menuTemplates.id, Number(id))).returning();
  if (!tpl) return { ok: false, error: "invalid" };
  const imgs = tpl.data.meals.map((m) => m.imageId).filter((x): x is string => !!x);
  if (imgs.length) await db.delete(schema.images).where(inArray(schema.images.id, imgs));
  await logActivity({ action: "menu.template_deleted", actor: me, details: { name: tpl.name }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}
