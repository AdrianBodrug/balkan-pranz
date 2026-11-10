import { eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import type { MealOption } from "./db/schema";
import { addDays, nowLocal } from "./dates";
import { isLang, type Lang } from "./i18n";

export type OrderEmailCopy = { subject: string; intro: string; footer: string };

export type AppSettings = {
  /** Days before Monday when the week closes (4 = Thursday). */
  deadlineDaysBefore: number;
  /** "HH:MM", Chișinău time. */
  deadlineTime: string;
  /** Price per meal option in MDL, used for accounting reports (0 = not set). */
  prices: Record<MealOption, number>;
  /** Who gets the week's orders by email when the deadline passes (empty = nobody). */
  orderEmailTo: string[];
  /** Language of that email and its Excel file. */
  orderEmailLang: Lang;
  orderEmailCopy: Partial<Record<Lang, OrderEmailCopy>>;
};

export const DEFAULT_SETTINGS: AppSettings = {
  deadlineDaysBefore: 4,
  deadlineTime: "16:00",
  prices: { standard: 0, obisnuit: 0, dieta: 0, post: 0 },
  orderEmailTo: [],
  orderEmailLang: "ro",
  orderEmailCopy: {},
};

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(schema.settings);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    ...DEFAULT_SETTINGS,
    ...(map.deadlineDaysBefore !== undefined && { deadlineDaysBefore: Number(map.deadlineDaysBefore) }),
    ...(typeof map.deadlineTime === "string" && { deadlineTime: map.deadlineTime }),
    prices: { ...DEFAULT_SETTINGS.prices, ...((map.prices as object) ?? {}) },
    ...(Array.isArray(map.orderEmailTo) && { orderEmailTo: map.orderEmailTo as string[] }),
    orderEmailCopy: (map.orderEmailCopy as AppSettings["orderEmailCopy"]) ?? {},
    ...(isLang(map.orderEmailLang) && { orderEmailLang: map.orderEmailLang }),
  };
}

export async function saveSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  await db
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

export function defaultDeadline(weekStart: string, s: AppSettings): string {
  return `${addDays(weekStart, -s.deadlineDaysBefore)}T${s.deadlineTime}`;
}

export type WeekStatus = { weekStart: string; deadline: string; open: boolean; overridden: boolean };

export async function getWeekStatuses(weekStarts: string[], s?: AppSettings): Promise<Map<string, WeekStatus>> {
  const settings = s ?? (await getSettings());
  const rows = weekStarts.length
    ? await db.select().from(schema.weeks).where(inArray(schema.weeks.weekStart, weekStarts))
    : [];
  const overrides = new Map(rows.map((r) => [r.weekStart, r.deadline]));
  const now = nowLocal();
  const out = new Map<string, WeekStatus>();
  for (const w of weekStarts) {
    const o = overrides.get(w);
    const deadline = o ?? defaultDeadline(w, settings);
    out.set(w, { weekStart: w, deadline, open: now < deadline, overridden: !!o });
  }
  return out;
}

export async function getWeekStatus(weekStart: string) {
  return (await getWeekStatuses([weekStart])).get(weekStart)!;
}

export async function setWeekDeadline(weekStart: string, deadline: string | null) {
  if (deadline === null) {
    await db.delete(schema.weeks).where(eq(schema.weeks.weekStart, weekStart));
    return;
  }
  await db
    .insert(schema.weeks)
    .values({ weekStart, deadline })
    .onConflictDoUpdate({ target: schema.weeks.weekStart, set: { deadline } });
}
