"use server";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { isMonday, isValidDate } from "@/lib/dates";
import { MEAL_OPTIONS } from "@/lib/meals";
import { saveSetting, setWeekDeadline, type AppSettings, type OrderEmailCopy } from "@/lib/settings";
import { isEmail } from "@/lib/mail";
import { isLang } from "@/lib/i18n";
import { sendOrderEmail, sendPreview } from "@/lib/jobs";
import { pushConfigured } from "@/lib/push";

async function guard() {
  const me = await getCurrentUser();
  if (!me || !isStaff(me.role)) throw new Error("Forbidden");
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
  revalidatePath("/admin/settings");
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

/** Who receives the orders email. */
export async function saveOrderEmail(to: string[], lang: string) {
  await guard();
  if (!Array.isArray(to) || to.some((address) => typeof address !== "string")) return { ok: false as const, error: "invalid" as const };
  const list = [...new Set(to.map((address) => address.trim().toLowerCase()).filter(Boolean))];
  if (list.length > 10 || list.some((x) => !isEmail(x) || x.length > 120) || !isLang(lang)) return { ok: false as const, error: "invalid" as const };
  await saveSetting("orderEmailTo", list);
  await saveSetting("orderEmailLang", lang);
  revalidatePath("/admin/settings");
  return { ok: true as const };
}

export async function saveOrderEmailCopy(lang: string, input: OrderEmailCopy) {
  if ((await getCurrentUser())?.role !== "admin" || !isLang(lang)) return { ok: false as const };
  if (typeof input?.subject !== "string" || typeof input.intro !== "string" || typeof input.footer !== "string") {
    return { ok: false as const };
  }
  const value = {
    [lang]: {
      subject: input.subject.trim().replace(/[\r\n]+/g, " ").slice(0, 200),
      intro: input.intro.trim().slice(0, 2000),
      footer: input.footer.trim().slice(0, 500),
    },
  };
  await db.insert(schema.settings).values({ key: "orderEmailCopy", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: sql`${schema.settings.value} || excluded.value` } });
  revalidatePath("/admin/settings");
  return { ok: true as const };
}

/** Sends a week's orders now (e.g. again after late changes). */
export async function sendOrdersNow(weekStart: string) {
  await guard();
  if (!isMonday(weekStart)) return { ok: false as const, error: "invalid" };
  try {
    const r = await sendOrderEmail(weekStart);
    revalidatePath("/admin/settings");
    return { ok: true as const, to: r.to };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    console.error("sendOrdersNow", err);
    return { ok: false as const, error: msg === "no-recipients" || msg === "mail-not-configured" ? msg : "send-failed" };
  }
}

/** Sends one person, right now, the notification they would get: the reminder if they have empty days, else a thank-you. */
export async function sendTestPush(userId: number) {
  await guard();
  if (!pushConfigured()) return { ok: false as const, devices: 0, kind: "thanks" as const };
  const [target] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.id, Number(userId)));
  if (!target) return { ok: false as const, devices: 0, kind: "thanks" as const };
  const { devices, kind } = await sendPreview(target.id);
  return { ok: devices > 0, devices, kind };
}
