import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/**
 * Production (Vercel): DATABASE_URL points at Postgres (Neon) → postgres.js driver.
 * Local development without DATABASE_URL: embedded Postgres (PGlite) stored in .data/pglite.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __db?: DB; __dbKind?: "postgres" | "pglite" };

function create(): { db: DB; kind: "postgres" | "pglite" } {
  const url = process.env.DATABASE_URL;
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const postgres = (require("postgres") as { default: typeof import("postgres").default }).default ?? require("postgres");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/postgres-js") as typeof import("drizzle-orm/postgres-js");
    const client = postgres(url, { prepare: false, max: 5 });
    return { db: drizzle(client, { schema }) as unknown as DB, kind: "postgres" };
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Connect a Postgres database (e.g. Neon) in Vercel.");
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/pglite") as typeof import("drizzle-orm/pglite");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require("node:fs") as typeof import("node:fs")).mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  return { db: drizzle(client, { schema }) as unknown as DB, kind: "pglite" };
}

function get() {
  if (!globalForDb.__db) {
    const { db, kind } = create();
    globalForDb.__db = db;
    globalForDb.__dbKind = kind;
  }
  return { db: globalForDb.__db, kind: globalForDb.__dbKind! };
}

export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    const real = get().db as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

export function dbKind() {
  return get().kind;
}

export { schema };
