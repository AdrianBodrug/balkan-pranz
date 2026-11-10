"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createSession, destroySession, getCurrentUser, homeFor } from "@/lib/auth";
import { normalizeLogin } from "@/lib/usernames";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/lib/passwords";
import { isLang } from "@/lib/i18n";
import { LANG_COOKIE } from "@/lib/i18n/server";
import { isTheme, THEME_COOKIE } from "@/lib/theme";
import { clientIp } from "@/lib/request";
import { logActivity } from "@/lib/activity";
import { orderedRestrictions } from "@/lib/diet";
import { attemptKey, clearAttempts, lockRemaining, recordFailure, tierFor } from "@/lib/login-limit";

export type FormState = { error?: string; ok?: boolean; message?: string; wait?: number } | undefined;

let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword("not-a-real-password"));

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const username = normalizeLogin(String(form.get("username") ?? "")).slice(0, 100);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!username || !password) return { error: "login.invalid" };

  const ip = await clientIp();
  const key = attemptKey(ip, username);
  const waiting = await lockRemaining(key);
  if (waiting > 0) return { error: "login.lockedFor", wait: Math.ceil(waiting / 1000) };

  const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  const ok = u && u.active ? await verifyPassword(password, u.passwordHash) : (await verifyPassword(password, await dummyHash()), false);

  if (!ok) {
    const lockMs = await recordFailure(key, tierFor(u?.role));
    await logActivity({
      action: lockMs ? "auth.locked" : "auth.login_failed",
      target: u ?? null,
      details: { username, ...(lockMs && { lockSeconds: lockMs / 1000 }) },
      ip,
    });
    return lockMs ? { error: "login.lockedFor", wait: Math.ceil(lockMs / 1000) } : { error: "login.invalid" };
  }

  await clearAttempts(key);
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, u.id));
  await logActivity({ action: "auth.login", actor: u, ip });
  await createSession(u.id, u.tokenVersion, u.role);
  redirect(homeFor(u.role));
}

export async function logout() {
  const me = await getCurrentUser();
  if (me) await logActivity({ action: "auth.logout", actor: me, ip: await clientIp() });
  await destroySession();
  redirect("/login");
}

export async function setLanguage(lang: string) {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function setTheme(theme: string) {
  if (!isTheme(theme)) return;
  (await cookies()).set(THEME_COOKIE, theme, { path: "/", maxAge: 60 * 60 * 24 * 365 * 2, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (next.length < MIN_PASSWORD_LENGTH) return { error: "account.tooShort" };
  if (next !== confirm) return { error: "account.mismatch" };
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, me.id));
  if (!(await verifyPassword(current, u.passwordHash))) return { error: "account.wrongPassword" };
  const [updated] = await db
    .update(schema.users)
    .set({
      passwordHash: await hashPassword(next),
      mustChangePassword: false,
      tokenVersion: sql`${schema.users.tokenVersion} + 1`,
    })
    .where(eq(schema.users.id, me.id))
    .returning({ v: schema.users.tokenVersion });
  await createSession(me.id, updated.v, me.role); // other devices are signed out, this one stays in
  await logActivity({ action: "auth.password_changed", actor: me, ip: await clientIp() });
  return { ok: true, message: "account.passwordChanged" };
}

/** The employee's own allergies / diet notes (shown to catering and accounting). */
export async function saveMyDietRestrictions(restrictions: string[], replaceLegacy: boolean) {
  const me = await getCurrentUser();
  if (!me?.ordersMeals || !Array.isArray(restrictions)) return { ok: false };
  const next = orderedRestrictions(restrictions);
  if (restrictions.some((restriction) => !next.some((allowed) => allowed === restriction))) return { ok: false };
  const [old] = await db.select({
    dietNote: schema.users.dietNote,
    restrictions: schema.users.dietRestrictions,
  }).from(schema.users).where(eq(schema.users.id, me.id));
  if (!old) return { ok: false };
  const previous = orderedRestrictions(old.restrictions ?? []);
  if (previous.join(",") !== next.join(",") || (replaceLegacy === true && old.dietNote)) {
    await db.update(schema.users).set({
      dietRestrictions: next.length ? next : null,
      ...(replaceLegacy === true ? { dietNote: null } : {}),
    }).where(eq(schema.users.id, me.id));
    await logActivity({
      action: "user.updated",
      actor: me,
      target: me,
      details: { changed: { dietNote: { from: [old.dietNote, ...previous].filter(Boolean).join(", "), to: [replaceLegacy === true ? null : old.dietNote, ...next].filter(Boolean).join(", ") } } },
      ip: await clientIp(),
    });
  }
  for (const path of ["/account", "/admin", "/admin/employees", "/catering"]) revalidatePath(path);
  return { ok: true };
}

/** "Later" on the first-login prompt. */
export async function dismissPasswordPrompt() {
  const me = await getCurrentUser();
  if (!me) return;
  await db.update(schema.users).set({ mustChangePassword: false }).where(eq(schema.users.id, me.id));
  revalidatePath("/", "layout");
}
