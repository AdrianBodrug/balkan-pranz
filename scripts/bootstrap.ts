/**
 * First-deploy setup, run automatically by `npm run build` on Vercel (after migrations).
 *
 * If the database has no accounts yet, it creates everyone from scripts/data.ts in one go:
 *   - "contabilitate" and "administrator" get ADMIN_INITIAL_PASSWORD (must be changed after login),
 *   - everyone else gets a random password that nobody knows. Accounting then issues real ones
 *     from Angajați → "Generează și descarcă" (Excel sheet) or the key icon per person.
 *
 * No password is ever printed. Once any account exists this script does nothing, so renaming or
 * deactivating people in the app is never undone by a later deploy.
 */
import { count } from "drizzle-orm";
import { db, schema } from "../src/lib/db";
import { generatePassword, hashPassword } from "../src/lib/passwords";
import { initialAccounts } from "./accounts";

const ADMIN_USERNAMES = ["contabilitate", "administrator"];
const MIN_ADMIN_PASSWORD = 10;

async function main() {
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  if (n > 0) {
    console.log(`Accounts already set up (${n}) – nothing to do.`);
    return;
  }

  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD ?? "";
  if (adminPassword.length < MIN_ADMIN_PASSWORD) {
    throw new Error(
      `The database has no accounts yet. Set ADMIN_INITIAL_PASSWORD (at least ${MIN_ADMIN_PASSWORD} characters) ` +
        "in Vercel → Settings → Environment Variables and redeploy. It becomes the first password of " +
        `${ADMIN_USERNAMES.join(" and ")}.`,
    );
  }

  const adminHash = await hashPassword(adminPassword);
  const rows: (typeof schema.users.$inferInsert)[] = [];
  for (const a of initialAccounts()) {
    const isAdmin = ADMIN_USERNAMES.includes(a.username);
    rows.push({
      username: a.username,
      firstName: a.first,
      lastName: a.last,
      role: a.role,
      ordersMeals: a.ordersMeals,
      passwordHash: isAdmin ? adminHash : await hashPassword(generatePassword()),
      mustChangePassword: true,
    });
  }
  await db.transaction(async (tx) => {
    await tx.insert(schema.users).values(rows);
  });

  console.log(
    `Created ${rows.length} accounts. Sign in as ${ADMIN_USERNAMES.join(" or ")} with ADMIN_INITIAL_PASSWORD, ` +
      "change it, then issue employee passwords from Angajați.",
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
