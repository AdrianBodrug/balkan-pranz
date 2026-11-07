/**
 * Activity log. Plain module (no Next.js imports) so command-line scripts can write to it too.
 */
import { lt } from "drizzle-orm";
import { db, schema } from "./db";

export type ActivityAction =
  | "auth.login"
  | "auth.login_failed"
  | "auth.locked"
  | "auth.logout"
  | "auth.password_changed"
  | "user.created"
  | "user.updated"
  | "user.password_reset"
  | "user.credentials_sheet"
  | "order.changed"
  | "order.override"
  | "order.imported"
  | "order.extra"
  | "order.guest_added"
  | "order.guest_removed"
  | "menu.saved"
  | "menu.photo"
  | "menu.photo_removed"
  | "menu.copied"
  | "menu.options"
  | "menu.default_extras"
  | "menu.template_saved"
  | "menu.template_applied"
  | "menu.template_deleted"
  | "settings.deadline"
  | "settings.prices"
  | "settings.week_deadline"
  | "settings.closed_day_added"
  | "settings.closed_day_removed"
  | "settings.order_email"
  | "notify.reminders"
  | "notify.orders_email"
  | "notify.test"
  | "export.week"
  | "export.month";

type Person = { id: number; firstName: string; lastName: string } | null | undefined;

export const personName = (p: { firstName: string; lastName: string }) => `${p.lastName} ${p.firstName}`.trim();

export async function logActivity(e: {
  action: ActivityAction;
  actor?: Person;
  /** Shown as the actor when there is no signed-in user (e.g. "CLI"). */
  actorLabel?: string;
  target?: Person;
  details?: Record<string, unknown>;
  ip?: string | null;
}) {
  try {
    await db.insert(schema.activityLog).values({
      actorId: e.actor?.id ?? null,
      actorName: e.actor ? personName(e.actor) : (e.actorLabel ?? null),
      action: e.action,
      targetUserId: e.target?.id ?? null,
      targetName: e.target ? personName(e.target) : null,
      details: e.details ?? null,
      ip: e.ip ?? null,
    });
    // Occasionally drop entries older than a year.
    if (Math.random() < 0.01) {
      await db.delete(schema.activityLog).where(lt(schema.activityLog.at, new Date(Date.now() - 365 * 86_400_000)));
    }
  } catch (err) {
    // Logging must never break the action itself.
    console.error("activity log failed", err);
  }
}
