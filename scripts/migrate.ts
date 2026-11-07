/** Applies SQL migrations from ./drizzle to the configured database (Postgres or local PGlite). */
import { db, dbKind } from "../src/lib/db";

async function main() {
  if (process.env.VERCEL && !process.env.DATABASE_URL) {
    console.error("DATABASE_URL missing on Vercel – skipping migrations.");
    process.exit(1);
  }
  const kind = dbKind();
  if (kind === "postgres") {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db as never, { migrationsFolder: "drizzle" });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as never, { migrationsFolder: "drizzle" });
  }
  console.log(`Migrations applied (${kind}).`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
