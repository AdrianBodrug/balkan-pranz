/**
 * Web push (lunch reminders). Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY; without them the
 * feature is simply hidden. Plain module so scripts can use it too.
 */
import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";

export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;
export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let ready = false;
function setup() {
  if (ready) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT?.trim() || "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY!.trim(),
    process.env.VAPID_PRIVATE_KEY!.trim(),
  );
  ready = true;
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

/** Sends one message per device of the given users. Devices that unsubscribed are removed. Returns devices reached. */
export async function sendPush(userIds: number[], message: (lang: string, userId: number) => PushMessage | null): Promise<number> {
  if (!pushConfigured() || !userIds.length) return 0;
  setup();
  const subs = await db.select().from(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.userId, userIds));
  let sent = 0;
  for (const s of subs) {
    const msg = message(s.lang, s.userId);
    if (!msg) continue;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 6 * 3600 });
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, s.endpoint));
      else console.error("push failed", code, (err as Error).message);
    }
  }
  return sent;
}

/** People who have reminders on, with how many devices each (for the test button in Settings). */
export async function pushRecipients() {
  const rows = await db
    .select({ userId: schema.pushSubscriptions.userId, firstName: schema.users.firstName, lastName: schema.users.lastName })
    .from(schema.pushSubscriptions)
    .innerJoin(schema.users, eq(schema.users.id, schema.pushSubscriptions.userId));
  const by = new Map<number, { id: number; name: string; devices: number }>();
  for (const r of rows) {
    const p = by.get(r.userId) ?? { id: r.userId, name: `${r.lastName} ${r.firstName}`.trim(), devices: 0 };
    p.devices++;
    by.set(r.userId, p);
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name, "ro"));
}
