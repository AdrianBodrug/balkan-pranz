"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { isValidDate, mondayOf, weekdayIndex } from "@/lib/dates";
import { isOfferedOn } from "@/lib/meals";
import { getWeekOptionsMap } from "@/lib/week-options";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { ensureHolidays } from "@/lib/holidays";

export type GuestInput = { date: string; name: string; choice: string; quantity: number; note: string };
type Res = { ok: true } | { ok: false; error: "forbidden" | "invalid" | "nameRequired" | "closed" };

async function staff() {
  const me = await getCurrentUser();
  return me && isStaff(me.role) ? me : null;
}

function revalidate() {
  for (const p of ["/admin", "/catering", "/admin/reports"]) revalidatePath(p);
}

/** Accounting adds a meal for someone without an account (visitor, trainee, training day). */
export async function addGuestMeal(input: GuestInput): Promise<Res> {
  const me = await staff();
  if (!me) return { ok: false, error: "forbidden" };
  const date = String(input.date);
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const note = String(input.note ?? "").trim().replace(/\s+/g, " ").slice(0, 160) || null;
  const quantity = Math.round(Number(input.quantity));
  if (!name) return { ok: false, error: "nameRequired" };
  if (!isValidDate(date) || weekdayIndex(date) > 4 || !Number.isFinite(quantity) || quantity < 1 || quantity > 200) return { ok: false, error: "invalid" };
  const week = mondayOf(date);
  const opts = (await getWeekOptionsMap([week])).get(week)!;
  if (!opts.some((o) => o.key === input.choice && o.kind === "main" && isOfferedOn(o, input.date))) return { ok: false, error: "invalid" };
  await ensureHolidays();
  const [closed] = await db.select().from(schema.closedDays).where(eq(schema.closedDays.date, date));
  if (closed) return { ok: false, error: "closed" };
  await db.insert(schema.guestMeals).values({ date, name, choice: input.choice, quantity, note, createdBy: me.id });
  const o = opts.find((x) => x.key === input.choice)!;
  await logActivity({
    action: "order.guest_added",
    actor: me,
    details: { date, name, quantity, choice: input.choice, labels: { [input.choice]: o.nameRo || o.nameRu || o.nameEn || input.choice } },
    ip: await clientIp(),
  });
  revalidate();
  return { ok: true };
}

export async function removeGuestMeal(id: number): Promise<Res> {
  const me = await staff();
  if (!me) return { ok: false, error: "forbidden" };
  const [g] = await db.delete(schema.guestMeals).where(eq(schema.guestMeals.id, Number(id))).returning();
  if (g) await logActivity({ action: "order.guest_removed", actor: me, details: { date: g.date, name: g.name, quantity: g.quantity, choice: g.choice }, ip: await clientIp() });
  revalidate();
  return { ok: true };
}
