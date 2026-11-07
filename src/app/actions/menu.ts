"use server";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { isValidDate, mondayOf, weekdayIndex } from "@/lib/dates";
import { ensureCustomized, getWeekOptionsMap } from "@/lib/week-options";
import type { Dish } from "@/lib/db/schema";
import { sanitizeImage } from "@/lib/images";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";

async function menuEditor() {
  const me = await getCurrentUser();
  return me && (isStaff(me.role) || me.role === "caterer") ? me : null;
}

/**
 * A weekday whose week offers this option. Only used right before writing the menu, so a week still
 * on the default options is saved as it is now (its default extras then never change later).
 */
async function valid(date: string, option: string): Promise<boolean> {
  if (!isValidDate(date) || weekdayIndex(date) > 4 || typeof option !== "string") return false;
  const opts = (await getWeekOptionsMap([mondayOf(date)])).get(mondayOf(date))!;
  const o = opts.find((x) => x.key === option);
  if (o?.kind === "extra") await ensureCustomized(mondayOf(date));
  return !!o;
}

function revalidate() {
  revalidatePath("/order");
  revalidatePath("/admin/menu");
  revalidatePath("/catering/menu");
}

export type MealInput = { dishesRo: string; dishesRu: string; noteRo: string; noteRu: string };

export async function saveMeal(date: string, option: string, input: MealInput) {
  const me = await menuEditor();
  if (!me || !(await valid(date, option))) return { ok: false as const };
  const ro = input.dishesRo.split("\n").map((s) => s.trim());
  const ru = input.dishesRu.split("\n").map((s) => s.trim());
  const dishes: Dish[] = [];
  for (let i = 0; i < Math.max(ro.length, ru.length) && dishes.length < 12; i++) {
    const d = { ro: (ro[i] ?? "").slice(0, 200), ru: (ru[i] ?? "").slice(0, 200) };
    if (d.ro || d.ru) dishes.push(d);
  }
  const values = {
    dishes,
    noteRo: input.noteRo.trim().slice(0, 500) || null,
    noteRu: input.noteRu.trim().slice(0, 500) || null,
    updatedAt: new Date(),
  };
  await db
    .insert(schema.meals)
    .values({ date, option, ...values })
    .onConflictDoUpdate({ target: [schema.meals.date, schema.meals.option], set: values });
  await logActivity({ action: "menu.saved", actor: me, details: { date, option, dishes: dishes.map((d) => d.ro || d.ru) }, ip: await clientIp() });
  revalidate();
  return { ok: true as const };
}

const MAX_BYTES = 3 * 1024 * 1024;

export async function uploadMealImage(date: string, option: string, form: FormData) {
  const me = await menuEditor();
  if (!me || !(await valid(date, option))) return { ok: false as const };
  const file = form.get("file");
  if (!(file instanceof File) || file.size > MAX_BYTES) return { ok: false as const };
  // Never store what the browser sent: decode and re-encode it (drops metadata, rejects non-images).
  const clean = await sanitizeImage(Buffer.from(await file.arrayBuffer()));
  if (!clean) return { ok: false as const };
  const id = randomUUID();
  await db.insert(schema.images).values({ id, mime: "image/jpeg", data: clean });
  const [old] = await db
    .select({ imageId: schema.meals.imageId })
    .from(schema.meals)
    .where(and(eq(schema.meals.date, date), eq(schema.meals.option, option)));
  await db
    .insert(schema.meals)
    .values({ date, option, imageId: id })
    .onConflictDoUpdate({ target: [schema.meals.date, schema.meals.option], set: { imageId: id, updatedAt: new Date() } });
  if (old?.imageId) await db.delete(schema.images).where(eq(schema.images.id, old.imageId));
  await logActivity({ action: "menu.photo", actor: me, details: { date, option }, ip: await clientIp() });
  revalidate();
  return { ok: true as const, imageId: id };
}

export async function removeMealImage(date: string, option: string) {
  const me = await menuEditor();
  if (!me || !(await valid(date, option))) return { ok: false as const };
  const [row] = await db
    .select({ imageId: schema.meals.imageId })
    .from(schema.meals)
    .where(and(eq(schema.meals.date, date), eq(schema.meals.option, option)));
  if (row?.imageId) {
    await db
      .update(schema.meals)
      .set({ imageId: null })
      .where(and(eq(schema.meals.date, date), eq(schema.meals.option, option)));
    await db.delete(schema.images).where(eq(schema.images.id, row.imageId));
    await logActivity({ action: "menu.photo_removed", actor: me, details: { date, option }, ip: await clientIp() });
  }
  revalidate();
  return { ok: true as const };
}

/**
 * Copies one day's meal (dishes + descriptions and/or photo) to other days, for the same option only.
 * Photos are duplicated so each day owns its copy (removing one never affects the others).
 */
export async function copyMealToDays(date: string, option: string, toDates: string[], what: { content: boolean; photo: boolean }) {
  const me = await menuEditor();
  if (!me || !(await valid(date, option))) return { ok: false as const };
  const targets: string[] = [];
  for (const d of [...new Set(toDates)]) if (d !== date && (await valid(d, option))) targets.push(d);
  if (!targets.length || targets.length > 31 || (!what.content && !what.photo)) return { ok: false as const };
  const [src] = await db.select().from(schema.meals).where(and(eq(schema.meals.date, date), eq(schema.meals.option, option)));
  if (!src) return { ok: false as const };

  const srcImage = what.photo && src.imageId ? (await db.select().from(schema.images).where(eq(schema.images.id, src.imageId)))[0] : null;
  const existing = new Map(
    (await db.select().from(schema.meals).where(and(inArray(schema.meals.date, targets), eq(schema.meals.option, option)))).map((m) => [m.date, m]),
  );

  for (const d of targets) {
    const set: Partial<typeof schema.meals.$inferInsert> = { updatedAt: new Date() };
    if (what.content) Object.assign(set, { dishes: src.dishes, noteRo: src.noteRo, noteRu: src.noteRu });
    if (srcImage) {
      const id = randomUUID();
      await db.insert(schema.images).values({ id, mime: srcImage.mime, data: srcImage.data });
      set.imageId = id;
    }
    await db
      .insert(schema.meals)
      .values({ date: d, option, ...set })
      .onConflictDoUpdate({ target: [schema.meals.date, schema.meals.option], set });
    const oldImage = existing.get(d)?.imageId;
    if (srcImage && oldImage) await db.delete(schema.images).where(eq(schema.images.id, oldImage));
  }
  await logActivity({ action: "menu.copied", actor: me, details: { date, option, to: targets, ...what }, ip: await clientIp() });
  revalidate();
  return { ok: true as const, count: targets.length };
}
