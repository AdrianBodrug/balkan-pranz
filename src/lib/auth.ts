import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import type { Role } from "./db/schema";
import { isStaff } from "./roles";

const COOKIE = "bp_session";
/** Seconds a sign-in lasts: long for employees (home-screen app), one day for accounting. */
const MAX_AGE_STANDARD = 60 * 60 * 24 * 90;
const MAX_AGE_ACCOUNTING = 60 * 60 * 24;
export const sessionMaxAge = (role: Role) => (isStaff(role) ? MAX_AGE_ACCOUNTING : MAX_AGE_STANDARD);

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
    return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret");
  }
  return new TextEncoder().encode(s);
}

export async function createSession(userId: number, tokenVersion: number, role: Role) {
  const maxAge = sessionMaxAge(role);
  const token = await new SignJWT({ v: tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export type CurrentUser = {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  role: Role;
  mustChangePassword: boolean;
  tokenVersion: number;
  ordersMeals: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const id = Number(payload.sub);
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    if (!u || !u.active || u.tokenVersion !== payload.v) return null;
    // Enforce the role's lifetime on the server too (e.g. someone promoted to accounting keeps no 90-day login).
    if (!payload.iat || Date.now() / 1000 - payload.iat > sessionMaxAge(u.role)) return null;
    return {
      id: u.id,
      username: u.username,
      firstName: u.firstName,
      lastName: u.lastName,
      role: u.role,
      mustChangePassword: u.mustChangePassword,
      tokenVersion: u.tokenVersion,
      ordersMeals: u.ordersMeals && u.role !== "caterer",
    };
  } catch {
    return null;
  }
});

export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect(homeFor(u.role));
  return u;
}

export function homeFor(role: Role) {
  return role === "caterer" ? "/catering" : isStaff(role) ? "/admin" : "/order";
}
