"use server";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { makeUsername } from "@/lib/usernames";
import { generatePassword, hashPassword } from "@/lib/passwords";
import type { Role } from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { clearAttemptsForUser } from "@/lib/login-limit";

import { canManage, isStaff, ROLES } from "@/lib/roles";
import { cleanDietNote } from "@/lib/diet";
import { departmentId } from "@/lib/departments";

/** Accounting and admin accounts manage users; what each may touch is decided by canManage(). */
async function admin() {
  const me = await getCurrentUser();
  return me && isStaff(me.role) ? me : null;
}

const FIELDS = ["firstName", "lastName", "department", "dietNote", "role", "active", "ordersMeals", "username"] as const;

export type UserInput = {
  firstName: string;
  lastName: string;
  department: string;
  dietNote: string;
  role: Role;
  active: boolean;
  ordersMeals: boolean;
};
type Result =
  | { ok: true; username?: string; password?: string }
  | { ok: false; error: "emp.exists" | "emp.required" | "emp.forbidden" | "dept.invalid" | "error" };

function clean(i: UserInput) {
  return {
    firstName: i.firstName.trim().replace(/\s+/g, " ").slice(0, 60),
    lastName: i.lastName.trim().replace(/\s+/g, " ").slice(0, 60),
    department: i.department || null,
    dietNote: cleanDietNote(i.dietNote),
    role: ROLES.includes(i.role) ? i.role : "employee",
    active: !!i.active,
    ordersMeals: !!i.ordersMeals && i.role !== "caterer",
  };
}

export async function createUser(input: UserInput): Promise<Result> {
  const me = await admin();
  if (!me) return { ok: false, error: "error" };
  const v = clean(input);
  if (!v.firstName) return { ok: false, error: "emp.required" };
  if (v.department && departmentId(v.department) !== v.department) return { ok: false, error: "dept.invalid" };
  if (!canManage(me.role, v.role)) return { ok: false, error: "emp.forbidden" };
  const username = makeUsername(v.firstName, v.lastName);
  const [dup] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username));
  if (dup) return { ok: false, error: "emp.exists" };
  const password = generatePassword();
  const [created] = await db
    .insert(schema.users)
    .values({ ...v, username, passwordHash: await hashPassword(password) })
    .returning({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName });
  await logActivity({ action: "user.created", actor: me, target: created, details: { username, role: v.role }, ip: await clientIp() });
  revalidatePath("/admin", "layout");
  return { ok: true, username, password };
}

export async function updateUser(id: number, input: UserInput): Promise<Result> {
  const me = await admin();
  if (!me) return { ok: false, error: "error" };
  const v = clean(input);
  if (!v.firstName) return { ok: false, error: "emp.required" };
  const [old] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  if (!old) return { ok: false, error: "error" };
  if (v.department && v.department !== old.department && departmentId(v.department) !== v.department) {
    return { ok: false, error: "dept.invalid" };
  }
  if (id === me.id) {
    v.role = old.role; // can't change your own role or lock yourself out
    v.active = true;
  } else if (!canManage(me.role, old.role) || !canManage(me.role, v.role)) {
    return { ok: false, error: "emp.forbidden" };
  }
  const username = makeUsername(v.firstName, v.lastName);
  const [dup] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.username, username), ne(schema.users.id, id)));
  if (dup) return { ok: false, error: "emp.exists" };
  const next = { ...v, username };
  const changed = Object.fromEntries(
    FIELDS.filter((f) => (old[f] ?? null) !== (next[f] ?? null)).map((f) => [f, { from: old[f] ?? null, to: next[f] ?? null }]),
  );
  await db
    .update(schema.users)
    .set({ ...v, username, ...(v.active ? {} : { tokenVersion: sql`${schema.users.tokenVersion} + 1` }) })
    .where(eq(schema.users.id, id));
  if (Object.keys(changed).length)
    await logActivity({ action: "user.updated", actor: me, target: { id, ...v }, details: { changed }, ip: await clientIp() });
  revalidatePath("/admin", "layout");
  if (old.department !== v.department) {
    revalidatePath("/account");
    revalidatePath("/catering");
  }
  return { ok: true, username };
}

export async function resetPassword(id: number): Promise<Result> {
  const me = await admin();
  if (!me) return { ok: false, error: "error" };
  const [target] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
  if (!target) return { ok: false, error: "error" };
  if (id !== me.id && !canManage(me.role, target.role)) return { ok: false, error: "emp.forbidden" };
  const password = generatePassword();
  const [u] = await db
    .update(schema.users)
    .set({
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      failedLogins: 0,
      lockedUntil: null,
      tokenVersion: sql`${schema.users.tokenVersion} + 1`,
    })
    .where(eq(schema.users.id, id))
    .returning({ id: schema.users.id, username: schema.users.username, firstName: schema.users.firstName, lastName: schema.users.lastName });
  if (!u) return { ok: false, error: "error" };
  await clearAttemptsForUser(u.username);
  await logActivity({ action: "user.password_reset", actor: me, target: u, ip: await clientIp() });
  return { ok: true, username: u.username, password };
}
