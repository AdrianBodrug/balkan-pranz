/**
 * Emergency password reset, run from your own computer:
 *
 *   npm run user:reset -- contabilitate
 *
 * Uses DATABASE_URL from the environment (the live Neon database) or the local dev database
 * when it isn't set. Prints the new password once, in your terminal only. The person must
 * change it after logging in; any open sessions of that account are signed out.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { db, dbKind, schema } from "../src/lib/db";
import { generatePassword, hashPassword } from "../src/lib/passwords";
import { logActivity } from "../src/lib/activity";
import { clearAttemptsForUser } from "../src/lib/login-limit";

async function main() {
  const username = (process.argv[2] ?? "").trim().toLowerCase();
  if (!username) {
    console.error("Usage: npm run user:reset -- <username>   (e.g. contabilitate)");
    process.exit(1);
  }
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
    .where(eq(schema.users.username, username))
    .returning({
      id: schema.users.id,
      username: schema.users.username,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      active: schema.users.active,
    });

  if (!u) {
    const admins = await db
      .select({ username: schema.users.username })
      .from(schema.users)
      .where(inArray(schema.users.role, ["accounting", "admin"]));
    console.error(`No account "${username}". Accounting accounts: ${admins.map((a) => a.username).join(", ") || "none"}`);
    process.exit(1);
  }

  await clearAttemptsForUser(u.username);
  await logActivity({ action: "user.password_reset", actorLabel: "Terminal (npm run user:reset)", target: u, ip: "cli" });

  const where = dbKind() === "postgres" ? "live database" : "LOCAL dev database (DATABASE_URL not set)";
  console.log(`\nNew password for ${u.username} (${where}):\n\n    ${password}\n`);
  if (!u.active) console.log("Note: this account is deactivated – activate it in Angajați before it can log in.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
