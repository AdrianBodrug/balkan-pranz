"use server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getLang } from "@/lib/i18n/server";

type Sub = { endpoint: string; keys?: { p256dh?: string; auth?: string } };

/** Stores (or re-assigns to the signed-in person) this device's reminder subscription. */
export async function subscribePush(sub: Sub) {
  const me = await getCurrentUser();
  if (!me || !me.ordersMeals) return { ok: false };
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || p256dh.length > 200 || !auth || auth.length > 100) return { ok: false };
  const lang = await getLang();
  await db
    .insert(schema.pushSubscriptions)
    .values({ endpoint, userId: me.id, p256dh, auth, lang })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: me.id, p256dh, auth, lang } });
  return { ok: true };
}

export async function unsubscribePush(endpoint: string) {
  const me = await getCurrentUser();
  if (!me) return { ok: false };
  await db
    .delete(schema.pushSubscriptions)
    .where(and(eq(schema.pushSubscriptions.endpoint, String(endpoint)), eq(schema.pushSubscriptions.userId, me.id)));
  return { ok: true };
}
