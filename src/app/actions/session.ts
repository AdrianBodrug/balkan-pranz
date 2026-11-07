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

export type FormState = { error?: string; ok?: boolean; message?: string } | undefined;

const MAX_ATTEMPTS = 8;
let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword("not-a-real-password"));
const LOCK_MINUTES = 10;

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const username = normalizeLogin(String(form.get("username") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!username || !password) return { error: "login.invalid" };

  const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (!u || !u.active) {
    await verifyPassword(password, await dummyHash()); // even out response timing
    return { error: "login.invalid" };
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) return { error: "login.locked" };

  if (!(await verifyPassword(password, u.passwordHash))) {
    const fails = u.failedLogins + 1;
    await db
      .update(schema.users)
      .set({
        failedLogins: fails >= MAX_ATTEMPTS ? 0 : fails,
        lockedUntil: fails >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      })
      .where(eq(schema.users.id, u.id));
    return { error: fails >= MAX_ATTEMPTS ? "login.locked" : "login.invalid" };
  }

  await db
    .update(schema.users)
    .set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.users.id, u.id));
  await createSession(u.id, u.tokenVersion);
  redirect(homeFor(u.role));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setLanguage(lang: string) {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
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
  await createSession(me.id, updated.v); // other devices are signed out, this one stays in
  return { ok: true, message: "account.passwordChanged" };
}

/** "Later" on the first-login prompt. */
export async function dismissPasswordPrompt() {
  const me = await getCurrentUser();
  if (!me) return;
  await db.update(schema.users).set({ mustChangePassword: false }).where(eq(schema.users.id, me.id));
  revalidatePath("/", "layout");
}
