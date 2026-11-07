/**
 * Runs during `npm run build`. With a real Postgres configured (Vercel), it applies migrations and,
 * on the very first deploy, creates the accounts (see scripts/bootstrap.ts). Locally it does nothing.
 */
import { execSync } from "node:child_process";

if (process.env.DATABASE_URL) {
  execSync("tsx scripts/migrate.ts", { stdio: "inherit" });
  execSync("tsx scripts/bootstrap.ts", { stdio: "inherit" });
} else {
  console.log("No DATABASE_URL – skipping migrations and account setup during build.");
}
