"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isMonday, isValidDate } from "@/lib/dates";
import { MEAL_OPTIONS } from "@/lib/meals";
import { saveSetting, setWeekDeadline, type AppSettings } from "@/lib/settings";

async function guard() {
  const me = await getCurrentUser();
  if (me?.role !== "accounting") throw new Error("Forbidden");
}
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveDeadline(daysBefore: number, time: string) {
  await guard();
  if (![1, 2, 3, 4, 5, 6, 7].includes(daysBefore) || !TIME.test(time)) return { ok: false };
  await saveSetting("deadlineDaysBefore", daysBefore);
  await saveSetting("deadlineTime", time);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function savePrices(prices: AppSettings["prices"]) {
  await guard();
  const clean = Object.fromEntries(
    MEAL_OPTIONS.map((o) => [o, Math.max(0, Math.min(10000, Math.round(Number(prices[o]) * 100) / 100 || 0))]),
  ) as AppSettings["prices"];
  await saveSetting("prices", clean);
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function saveWeekOverride(weekStart: string, deadline: string | null) {
  await guard();
  if (!isMonday(weekStart)) return { ok: false };
  if (deadline !== null && !(isValidDate(deadline.slice(0, 10)) && TIME.test(deadline.slice(11)) && deadline[10] === "T")) return { ok: false };
  await setWeekDeadline(weekStart, deadline);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function addClosedDay(date: string, label: string) {
  await guard();
  if (!isValidDate(date)) return { ok: false };
  await db
    .insert(schema.closedDays)
    .values({ date, label: label.trim().slice(0, 80) })
    .onConflictDoUpdate({ target: schema.closedDays.date, set: { label: label.trim().slice(0, 80) } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeClosedDay(date: string) {
  await guard();
  await db.delete(schema.closedDays).where(eq(schema.closedDays.date, date));
  revalidatePath("/", "layout");
  return { ok: true };
}
