/**
 * Imports a transcribed paper lunch form (scripts/paper/<week>.ts) into the database.
 *
 *   npm run import:paper                 → preview only (nothing is written)
 *   npm run import:paper -- --apply      → write it
 *   options: --overwrite  replace choices people already made in the app (default: keep theirs)
 *            --no-menu    don't add the week's menu
 *
 * Uses DATABASE_URL when set (the live database), otherwise the local dev database.
 */
import { and, gte, lte } from "drizzle-orm";
import { db, dbKind, schema } from "../src/lib/db";
import type { Choice } from "../src/lib/db/schema";
import { makeUsername } from "../src/lib/usernames";
import { workDays } from "../src/lib/dates";
import { MEAL_OPTIONS } from "../src/lib/meals";
import { logActivity } from "../src/lib/activity";
import { getWeekOptions } from "../src/lib/week-options";
import { DEMO_MENU, DEMO_WEEK } from "./data";
import { NOTES, ROWS, WEEK } from "./paper/2026-11-09";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const overwrite = args.has("--overwrite");
const withMenu = !args.has("--no-menu");
const CODE: Record<string, Choice> = { S: "standard", O: "obisnuit", D: "dieta", P: "post", A: "absent" };
const DAY = ["Lun", "Mar", "Mie", "Joi", "Vin"];

async function main() {
  const days = workDays(WEEK);
  console.log(`\n${apply ? "IMPORTING" : "PREVIEW (nothing is written — add --apply to import)"} · week ${days[0]} … ${days[4]} · ${dbKind() === "postgres" ? "LIVE database" : "local dev database"}\n`);

  // The week must offer every option the paper uses, otherwise the choices would be stored but hidden.
  const { options } = await getWeekOptions(WEEK);
  const offered = new Set(options.filter((o) => o.kind === "main").map((o) => o.key));
  const needed = [...new Set(ROWS.flatMap(([, , codes]) => codes.filter((c) => c in CODE && c !== "A").map((c) => CODE[c])))];
  const missing = needed.filter((k) => !offered.has(k));
  if (missing.length) {
    const names: Record<string, string> = { standard: "Standard", obisnuit: "Obișnuit", dieta: "Dietă", post: "Post / Vegan" };
    console.error(
      `STOPPED — nothing written. The week ${days[0]} … ${days[4]} doesn't offer: ${missing.map((k) => names[k] ?? k).join(", ")}.\n` +
        `The paper form uses ${missing.length > 1 ? "these options" : "this option"}. In the app go to Meniu → this week → ` +
        `"Adaugă înapoi" (or "Revino la opțiunile implicite"), then run the import again.\n`,
    );
    process.exit(1);
  }

  const users = await db.select().from(schema.users);
  const byUsername = new Map(users.map((u) => [u.username, u]));
  const existing = await db.select().from(schema.orders).where(and(gte(schema.orders.date, days[0]), lte(schema.orders.date, days[4])));
  const existingKey = new Set(existing.map((o) => `${o.userId}|${o.date}`));
  const closed = new Set((await db.select().from(schema.closedDays)).map((c) => c.date));

  const unmatched: string[] = [];
  const writes: { userId: number; date: string; choice: Choice }[] = [];
  let kept = 0;
  for (const [last, first, codes] of ROWS) {
    const u = byUsername.get(makeUsername(first, last));
    if (!u) {
      unmatched.push(`${last} ${first}`.trim());
      continue;
    }
    codes.forEach((c, i) => {
      if (c === "-" || closed.has(days[i])) return;
      if (existingKey.has(`${u.id}|${days[i]}`) && !overwrite) return void kept++;
      writes.push({ userId: u.id, date: days[i], choice: CODE[c] });
    });
  }

  // Summary per day
  const count = (d: string, ch: Choice) => writes.filter((w) => w.date === d && w.choice === ch).length;
  console.log("        " + ["Standard", "Obișnuit", "Dietă", "Post", "Absent"].map((h) => h.padStart(9)).join(""));
  days.forEach((d, i) => console.log(`${DAY[i]} ${d.slice(8)}  ` + (["standard", "obisnuit", "dieta", "post", "absent"] as Choice[]).map((c) => String(count(d, c)).padStart(9)).join("")));
  console.log(`\n${writes.length} choices to write · ${kept} kept (already chosen in the app) · ${ROWS.length - unmatched.length}/${ROWS.length} people matched`);
  if (unmatched.length) console.log(`Not found (skipped): ${unmatched.join(", ")}`);
  if ([...closed].some((c) => days.includes(c))) console.log(`Days marked closed are skipped: ${days.filter((d) => closed.has(d)).join(", ")}`);

  let menuAdded = 0;
  const haveMeals = new Set(
    (await db.select().from(schema.meals).where(and(gte(schema.meals.date, days[0]), lte(schema.meals.date, days[4])))).map((m) => `${m.date}|${m.option}`),
  );
  const menuRows =
    withMenu && WEEK === DEMO_WEEK
      ? days.flatMap((date, i) =>
          MEAL_OPTIONS.filter((o) => !haveMeals.has(`${date}|${o}`)).map((option) => ({
            date,
            option,
            dishes: DEMO_MENU[i][option].map(([ro, ru]) => ({ ro, ru })),
          })),
        )
      : [];
  console.log(`Menu: ${menuRows.length ? `${menuRows.length} of 20 meal entries will be added` : "already present (left unchanged)"}`);

  console.log("\nCheck these cells from the paper:\n" + NOTES.map((n) => `  • ${n}`).join("\n"));

  if (!apply) {
    console.log("\nNothing written. Run again with --apply to import.\n");
    process.exit(0);
  }

  await db.transaction(async (tx) => {
    for (const w of writes) {
      const values = { choice: w.choice, updatedAt: new Date(), updatedBy: null };
      await tx
        .insert(schema.orders)
        .values({ ...w, ...values })
        .onConflictDoUpdate({ target: [schema.orders.userId, schema.orders.date], set: values });
    }
    if (menuRows.length) await tx.insert(schema.meals).values(menuRows).onConflictDoNothing();
  });
  menuAdded = menuRows.length;
  await logActivity({
    action: "order.imported",
    actorLabel: "Import din formularul de hârtie",
    details: { week: WEEK, count: writes.length, menu: menuAdded },
    ip: "cli",
  });
  console.log(`\nDone: ${writes.length} choices imported${menuAdded ? `, ${menuAdded} menu entries added` : ""}.\n`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
