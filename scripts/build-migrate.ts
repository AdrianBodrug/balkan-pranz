/** Runs migrations during `npm run build` only when a real Postgres is configured (e.g. on Vercel). */
import { execSync } from "node:child_process";

if (process.env.DATABASE_URL) {
  execSync("tsx scripts/migrate.ts", { stdio: "inherit" });
} else {
  console.log("No DATABASE_URL – skipping migrations during build.");
}
