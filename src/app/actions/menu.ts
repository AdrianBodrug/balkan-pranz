"use server";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isValidDate, weekdayIndex } from "@/lib/dates";
import { isMealOption } from "@/lib/meals";
import type { Dish, MealOption } from "@/lib/db/schema";

async function canEditMenu() {
  const me = await getCurrentUser();
  return !!me && (me.role === "accounting" || me.role === "caterer");
}

function valid(date: string, option: string): option is MealOption {
  return isValidDate(date) && weekdayIndex(date) <= 4 && isMealOption(option);
}

function revalidate() {
  revalidatePath("/order");
  revalidatePath("/admin/menu");
  revalidatePath("/catering/menu");
}

export type MealInput = { dishesRo: string; dishesRu: string; noteRo: string; noteRu: string };

export async function saveMeal(date: string, option: string, input: MealInput) {
  if (!(await canEditMenu()) || !valid(date, option)) return { ok: false as const };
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
  revalidate();
  return { ok: true as const };
}

const MAX_BYTES = 3 * 1024 * 1024;
const MIMES = ["image/jpeg", "image/png", "image/webp"];

export async function uploadMealImage(date: string, option: string, form: FormData) {
  if (!(await canEditMenu()) || !valid(date, option)) return { ok: false as const };
  const file = form.get("file");
  if (!(file instanceof File) || !MIMES.includes(file.type) || file.size > MAX_BYTES) return { ok: false as const };
  const id = randomUUID();
  await db.insert(schema.images).values({ id, mime: file.type, data: Buffer.from(await file.arrayBuffer()) });
  const [old] = await db
    .select({ imageId: schema.meals.imageId })
    .from(schema.meals)
    .where(and(eq(schema.meals.date, date), eq(schema.meals.option, option)));
  await db
    .insert(schema.meals)
    .values({ date, option, imageId: id })
    .onConflictDoUpdate({ target: [schema.meals.date, schema.meals.option], set: { imageId: id, updatedAt: new Date() } });
  if (old?.imageId) await db.delete(schema.images).where(eq(schema.images.id, old.imageId));
  revalidate();
  return { ok: true as const, imageId: id };
}

export async function removeMealImage(date: string, option: string) {
  if (!(await canEditMenu()) || !valid(date, option)) return { ok: false as const };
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
  }
  revalidate();
  return { ok: true as const };
}
