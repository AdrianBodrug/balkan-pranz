/**
 * Escalating lockouts for failed sign-ins, counted per network address + username.
 * Counting per pair means one person's typos never lock out colleagues behind the same office
 * network, and nobody can lock out another person's account from somewhere else.
 *
 * Every 5 failed tries trigger the next lock. Lock lengths:
 *   employees & caterer: 30s, 1m, 2m, 5m, 10m, 15m, then 30m for every further round
 *   accounting:          1m, 2m, 5m, 10m, 15m, then doubling (30m, 1h, 2h …), capped at 24h
 * A successful sign-in clears the counter; 24h without failures also starts it over.
 */
import { eq, like } from "drizzle-orm";
import { db, schema } from "./db";
import type { Role } from "./db/schema";

export const TRIES_PER_ROUND = 5;
const S = 1000;
const M = 60 * S;
const STANDARD = [30 * S, 1 * M, 2 * M, 5 * M, 10 * M, 15 * M, 30 * M];
const ADMIN = [1 * M, 2 * M, 5 * M, 10 * M, 15 * M];
const ADMIN_CAP = 24 * 60 * M;
const RESET_AFTER = 24 * 60 * M;

export type Tier = "standard" | "admin";
export const tierFor = (role: Role | undefined): Tier => (role === "accounting" || role === "admin" ? "admin" : "standard");

/** Length of the n-th lock (1-based). */
export function lockDuration(tier: Tier, level: number): number {
  if (tier === "standard") return STANDARD[Math.min(level, STANDARD.length) - 1];
  if (level <= ADMIN.length) return ADMIN[level - 1];
  return Math.min(ADMIN[ADMIN.length - 1] * 2 ** (level - ADMIN.length), ADMIN_CAP);
}

export const attemptKey = (ip: string, username: string) => `${ip}|${username}`;

/** Milliseconds left on an active lock, or 0. */
export async function lockRemaining(key: string, now = new Date()): Promise<number> {
  const [row] = await db.select().from(schema.loginAttempts).where(eq(schema.loginAttempts.key, key));
  if (!row?.lockedUntil) return 0;
  return Math.max(0, row.lockedUntil.getTime() - now.getTime());
}

/** Records a failed try. Returns the new lock length in ms if this try triggered a lock, else 0. */
export async function recordFailure(key: string, tier: Tier, now = new Date()): Promise<number> {
  const [row] = await db.select().from(schema.loginAttempts).where(eq(schema.loginAttempts.key, key));
  const stale = !row || now.getTime() - row.updatedAt.getTime() > RESET_AFTER;
  let failures = (stale ? 0 : row.failures) + 1;
  let level = stale ? 0 : row.level;
  let lockedUntil: Date | null = null;
  let lockMs = 0;
  if (failures >= TRIES_PER_ROUND) {
    level += 1;
    lockMs = lockDuration(tier, level);
    lockedUntil = new Date(now.getTime() + lockMs);
    failures = 0;
  }
  const values = { failures, level, lockedUntil, updatedAt: now };
  await db
    .insert(schema.loginAttempts)
    .values({ key, ...values })
    .onConflictDoUpdate({ target: schema.loginAttempts.key, set: values });
  return lockMs;
}

export async function clearAttempts(key: string) {
  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.key, key));
}

/** Clears every network's counter for one username (used by password resets). */
export async function clearAttemptsForUser(username: string) {
  await db.delete(schema.loginAttempts).where(like(schema.loginAttempts.key, `%|${username}`));
}
