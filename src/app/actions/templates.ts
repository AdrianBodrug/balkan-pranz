"use server";
import { randomUUID } from "node:crypto";
import { and, eq, gte, inArray, lte, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema, type DB } from "@/lib/db";
import type { TemplateData } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { addDays, isMonday, mondayOf, todayLocal, weekdayIndex, workDays } from "@/lib/dates";
import { defaultWeekOptions, isOfferedOn } from "@/lib/meals";
import { getWeekOptions } from "@/lib/week-options";
import { purgeOptionsForDates } from "@/lib/option-data";

type Res = { ok: true; meals?: number } | { ok: false; error: "forbidden" | "invalid" | "nameRequired" | "empty" };

async function editor() {
  const me = await getCurrentUser();
  return me && (isStaff(me.role) || me.role === "caterer") ? me : null;
}

function revalidate() {
  for (const p of ["/admin/menu", "/catering/menu", "/order", "/admin", "/catering"]) revalidatePath(p);
}

/** Copies a photo so a template and a week never share (and delete) the same image. */
async function copyImage(id: string | null, conn: DB = db): Promise<string | null> {
  if (!id) return null;
  const [img] = await conn.select().from(schema.images).where(eq(schema.images.id, id));
  if (!img) return null;
  const newId = randomUUID();
  await conn.insert(schema.images).values({ id: newId, mime: img.mime, data: img.data });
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
    return option && isOfferedOn(option, m.date) && (m.dishes.length > 0 || m.noteRo || m.noteRu || m.noteEn || m.imageId);
  });
  if (!kept.length) return { ok: false, error: "empty" };
  const data: TemplateData = {
    options: customized ? options.map(({ key, kind, nameRo, nameRu, nameEn, price, variants, weekdays, accent }) => ({ key, kind, nameRo, nameRu, nameEn, price, variants: variants ?? null, weekdays: weekdays ?? null, accent: accent ?? null })) : null,
    meals: [],
  };
  for (const m of kept)
    data.meals.push({ weekday: weekdayIndex(m.date), option: m.option, dishes: m.dishes, noteRo: m.noteRo, noteRu: m.noteRu, noteEn: m.noteEn, imageId: await copyImage(m.imageId) });
  await db.insert(schema.menuTemplates).values({ name: clean, data, createdBy: me.id });
  revalidate();
  return { ok: true, meals: kept.length };
}

/** Replaces the menus for the selected upcoming weeks as one transaction. */
export async function applyTemplate(id: number, weekStarts: string[], confirmed: boolean): Promise<Res & { weeks?: number }> {
  const me = await editor();
  if (!me) return { ok: false, error: "forbidden" };
  const firstUpcoming = addDays(mondayOf(todayLocal()), 7);
  const weeks = [...new Set(Array.isArray(weekStarts) ? weekStarts : [])].sort();
  if (confirmed !== true || !weeks.length || weeks.length > 12 ||
      weeks.some((w) => typeof w !== "string" || !isMonday(w) || w < firstUpcoming)) {
    return { ok: false, error: "invalid" };
  }

  const total = await db.transaction(async (tx) => {
    const [tpl] = await tx.select().from(schema.menuTemplates)
      .where(eq(schema.menuTemplates.id, Number(id))).for("share");
    if (!tpl) return null;
    let written = 0;
    for (const week of weeks) written += await applyToWeek(tx, tpl.data, week);
    return written;
  });
  if (total === null) return { ok: false, error: "invalid" };
  revalidate();
  return { ok: true, meals: total, weeks: weeks.length };
}

async function applyToWeek(tx: DB, data: TemplateData, weekStart: string): Promise<number> {
  const days = workDays(weekStart);
  const weekWhere = eq(schema.weekOptions.weekStart, weekStart);
  const rows = await tx.select().from(schema.weekOptions)
    .where(weekWhere).orderBy(schema.weekOptions.key).for("update");
  const current = rows.length ? rows : defaultWeekOptions();
  const options = data.options ?? defaultWeekOptions();
  const offered = new Map(options.map((o) => [o.key, o]));

  // Keep orders for options that still exist on the same day and have the same kind.
  for (const date of days) {
    const removed = current.filter((o) => {
      const next = offered.get(o.key);
      return !next || next.kind !== o.kind || !isOfferedOn(next, date);
    }).map((o) => o.key);
    await purgeOptionsForDates([date], removed, tx);
  }
  for (const option of options) {
    if (option.kind !== "extra") continue;
    const variants = option.variants?.map((v) => v.key) ?? [];
    await tx.update(schema.orderExtras).set({ variant: null }).where(and(
      inArray(schema.orderExtras.date, days),
      eq(schema.orderExtras.optionKey, option.key),
      variants.length ? notInArray(schema.orderExtras.variant, variants) : undefined,
    ));
  }

  await tx.delete(schema.weekOptions).where(weekWhere);
  if (data.options?.length) {
    await tx.insert(schema.weekOptions).values(data.options.map((option, position) => ({
      ...option,
      weekStart,
      position,
    })));
  }

  const removedMeals = await tx.delete(schema.meals).where(inArray(schema.meals.date, days))
    .returning({ imageId: schema.meals.imageId });
  const images = removedMeals.flatMap(({ imageId }) => imageId ? [imageId] : []);
  if (images.length) await tx.delete(schema.images).where(inArray(schema.images.id, images));

  const closed = new Set((await tx.select().from(schema.closedDays)
    .where(inArray(schema.closedDays.date, days))).map((c) => c.date));
  let written = 0;
  for (const m of data.meals) {
    const date = days[m.weekday];
    const option = offered.get(m.option);
    if (!date || closed.has(date) || !option || !isOfferedOn(option, date)) continue;
    await tx.insert(schema.meals).values({
      date, option: m.option, dishes: m.dishes, noteRo: m.noteRo, noteRu: m.noteRu,
      noteEn: m.noteEn ?? null, imageId: await copyImage(m.imageId, tx),
    });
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
  revalidate();
  return { ok: true };
}
