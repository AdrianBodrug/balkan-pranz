"use server";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { makeUsername } from "@/lib/usernames";
import { generatePassword, hashPassword } from "@/lib/passwords";
import type { Role } from "@/lib/db/schema";

const ROLES: Role[] = ["employee", "accounting", "caterer"];

async function admin() {
  const me = await getCurrentUser();
  return me?.role === "accounting" ? me : null;
}

export type UserInput = { firstName: string; lastName: string; department: string; role: Role; active: boolean; ordersMeals: boolean };
type Result = { ok: true; username?: string; password?: string } | { ok: false; error: "emp.exists" | "emp.required" | "error" };

function clean(i: UserInput) {
  return {
    firstName: i.firstName.trim().replace(/\s+/g, " ").slice(0, 60),
    lastName: i.lastName.trim().replace(/\s+/g, " ").slice(0, 60),
    department: i.department.trim().slice(0, 80) || null,
    role: ROLES.includes(i.role) ? i.role : "employee",
    active: !!i.active,
    ordersMeals: !!i.ordersMeals && i.role !== "caterer",
  };
}

export async function createUser(input: UserInput): Promise<Result> {
  if (!(await admin())) return { ok: false, error: "error" };
  const v = clean(input);
  if (!v.firstName) return { ok: false, error: "emp.required" };
  const username = makeUsername(v.firstName, v.lastName);
  const [dup] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username));
  if (dup) return { ok: false, error: "emp.exists" };
  const password = generatePassword();
  await db.insert(schema.users).values({ ...v, username, passwordHash: await hashPassword(password) });
  revalidatePath("/admin", "layout");
  return { ok: true, username, password };
}

export async function updateUser(id: number, input: UserInput): Promise<Result> {
  const me = await admin();
  if (!me) return { ok: false, error: "error" };
  const v = clean(input);
  if (!v.firstName) return { ok: false, error: "emp.required" };
  if (id === me.id) {
    v.role = "accounting"; // can't lock yourself out
    v.active = true;
  }
  const username = makeUsername(v.firstName, v.lastName);
  const [dup] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.username, username), ne(schema.users.id, id)));
  if (dup) return { ok: false, error: "emp.exists" };
  await db
    .update(schema.users)
    .set({ ...v, username, ...(v.active ? {} : { tokenVersion: sql`${schema.users.tokenVersion} + 1` }) })
    .where(eq(schema.users.id, id));
  revalidatePath("/admin", "layout");
  return { ok: true, username };
}

export async function resetPassword(id: number): Promise<Result> {
  if (!(await admin())) return { ok: false, error: "error" };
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
    .returning({ username: schema.users.username });
  if (!u) return { ok: false, error: "error" };
  return { ok: true, username: u.username, password };
}
