"use server";
import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { makeUsername } from "@/lib/usernames";
import { generatePassword, hashPassword } from "@/lib/passwords";
import type { Role } from "@/lib/db/schema";
import { clearAttemptsForUser } from "@/lib/login-limit";

import { canManage, isStaff, ROLES } from "@/lib/roles";
import { cleanDietNote } from "@/lib/diet";
import { unusedProfile } from "@/lib/user-lifecycle";
import { departmentId } from "@/lib/departments";

/** Accounting and admin accounts manage users; what each may touch is decided by canManage(). */
async function admin() {
  const me = await getCurrentUser();
  return me && isStaff(me.role) ? me : null;
}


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
  | { ok: false; error: "emp.exists" | "emp.required" | "emp.forbidden" | "emp.profileChanged" | "emp.deleteUsed" | "dept.invalid" | "error" };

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
  await db
    .insert(schema.users)
    .values({ ...v, username, passwordHash: await hashPassword(password) });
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
  if (old.archivedAt) v.active = false;
  const [updated] = await db
    .update(schema.users)
    .set({ ...v, username, ...(v.active ? {} : { tokenVersion: sql`${schema.users.tokenVersion} + 1` }) })
    .where(and(eq(schema.users.id, id), eq(schema.users.role, old.role),
      old.archivedAt ? isNotNull(schema.users.archivedAt) : isNull(schema.users.archivedAt)))
    .returning({ id: schema.users.id });
  if (!updated) return { ok: false, error: "emp.profileChanged" };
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
    .returning({ id: schema.users.id, username: schema.users.username });
  if (!u) return { ok: false, error: "error" };
  await clearAttemptsForUser(u.username);
  return { ok: true, username: u.username, password };
}

export async function setUserArchived(id: number, archived: boolean): Promise<Result> {
  const me = await admin();
  if (!me || id === me.id) return { ok: false, error: "emp.forbidden" };
  const [target] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
  if (!target || !canManage(me.role, target.role)) return { ok: false, error: "emp.forbidden" };

  const [updated] = await db.update(schema.users)
    .set({
      archivedAt: archived ? new Date() : null,
      active: false,
      tokenVersion: sql`${schema.users.tokenVersion} + 1`,
    })
    .where(and(eq(schema.users.id, id), eq(schema.users.role, target.role),
      archived ? isNull(schema.users.archivedAt) : isNotNull(schema.users.archivedAt)))
    .returning({ id: schema.users.id });
  if (!updated) return { ok: false, error: "emp.profileChanged" };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function deleteUnusedUser(id: number): Promise<Result> {
  const me = await admin();
  if (!me || id === me.id) return { ok: false, error: "emp.forbidden" };
  const [target] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, id));
  if (!target || !canManage(me.role, target.role)) return { ok: false, error: "emp.forbidden" };

  try {
    const [deleted] = await db.delete(schema.users)
      .where(and(eq(schema.users.id, id), eq(schema.users.role, target.role), unusedProfile()))
      .returning({ id: schema.users.id });
    if (!deleted) return { ok: false, error: "emp.deleteUsed" };
  } catch (error) {
    // The foreign keys also protect an order inserted concurrently with deletion.
    const cause = error instanceof Error ? error.cause : null;
    if (cause && typeof cause === "object" && "code" in cause && (cause.code === "23001" || cause.code === "23503")) {
      return { ok: false, error: "emp.deleteUsed" };
    }
    throw error;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}
