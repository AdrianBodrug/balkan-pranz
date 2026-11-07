/**
 * Creates the employee + role accounts (skips ones that already exist) and default settings.
 * New passwords are written to ./credentials/*.csv (git-ignored) — never printed.
 *
 *   npm run db:seed            → accounts only (safe to run against production)
 *   npm run db:seed -- --demo  → also the 9–13 Nov 2026 menu and random sample choices (local testing)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { and, eq, gte, lte } from "drizzle-orm";
import { db, dbKind, schema } from "../src/lib/db";
import { makeUsername } from "../src/lib/usernames";
import { generatePassword, hashPassword } from "../src/lib/passwords";
import { addDays, mondayOf, todayLocal, workDays } from "../src/lib/dates";
import { CHOICES, MEAL_OPTIONS } from "../src/lib/meals";
import { DEMO_MENU, DEMO_WEEK, EMPLOYEES, ROLE_ACCOUNTS } from "./data";

const demo = process.argv.includes("--demo");

async function main() {
  console.log(`Seeding ${dbKind()} database${demo ? " (with demo data)" : ""}…`);
  const existing = new Set((await db.select({ u: schema.users.username }).from(schema.users)).map((r) => r.u));
  const created: { username: string; password: string; name: string; role: string }[] = [];

  const all = [
    ...EMPLOYEES.map((e) => ({ username: makeUsername(e.first, e.last), first: e.first, last: e.last, role: "employee" as const })),
    ...ROLE_ACCOUNTS.map((a) => ({ ...a, ordersMeals: false })),
  ];
  for (const a of all) {
    if (existing.has(a.username)) continue;
    const password = generatePassword();
    await db.insert(schema.users).values({
      username: a.username,
      firstName: a.first,
      lastName: a.last,
      role: a.role,
      ordersMeals: "ordersMeals" in a ? a.ordersMeals : true,
      passwordHash: await hashPassword(password),
    });
    existing.add(a.username);
    created.push({ username: a.username, password, name: `${a.last} ${a.first}`.trim(), role: a.role });
  }

  if (created.length) {
    mkdirSync("credentials", { recursive: true });
    const file = `credentials/passwords-${dbKind()}-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`;
    const csv =
      "﻿Nume;Utilizator;Parolă;Rol\n" +
      created.map((c) => [c.name, c.username, c.password, c.role].join(";")).join("\n");
    writeFileSync(file, csv);
    console.log(`Created ${created.length} accounts. Passwords saved to ${file}`);
  } else {
    console.log("All accounts already exist.");
  }

  if (demo) await seedDemo();
  process.exit(0);
}

async function seedDemo() {
  const days = workDays(DEMO_WEEK);
  for (let i = 0; i < 5; i++) {
    for (const option of MEAL_OPTIONS) {
      const dishes = DEMO_MENU[i][option].map(([ro, ru]) => ({ ro, ru }));
      await db
        .insert(schema.meals)
        .values({ date: days[i], option, dishes })
        .onConflictDoUpdate({ target: [schema.meals.date, schema.meals.option], set: { dishes } });
    }
  }
  // Keep the demo week open for choices until the Sunday before, 20:00.
  await db
    .insert(schema.weeks)
    .values({ weekStart: DEMO_WEEK, deadline: `${addDays(DEMO_WEEK, -1)}T20:00` })
    .onConflictDoNothing();

  // Random sample choices for the current week and ~60% of employees in the demo week.
  const people = await db.select().from(schema.users).where(and(eq(schema.users.role, "employee"), eq(schema.users.ordersMeals, true)));
  const thisWeek = mondayOf(todayLocal());
  const weights = ["standard", "standard", "obisnuit", "obisnuit", "dieta", "dieta", "dieta", "post", "absent"] as const;
  const rnd = mulberry(42);
  for (const week of [thisWeek, DEMO_WEEK]) {
    const wd = workDays(week);
    await db
      .delete(schema.orders)
      .where(and(gte(schema.orders.date, wd[0]), lte(schema.orders.date, wd[4])));
    for (const p of people) {
      if (week === DEMO_WEEK && rnd() > 0.6) continue;
      if (week !== DEMO_WEEK && rnd() > 0.92) continue;
      const usual = weights[Math.floor(rnd() * weights.length)];
      for (const d of wd) {
        const choice = rnd() < 0.7 ? usual : weights[Math.floor(rnd() * weights.length)];
        if (!CHOICES.includes(choice)) continue;
        await db.insert(schema.orders).values({ userId: p.id, date: d, choice });
      }
    }
  }
  console.log(`Demo menu for ${DEMO_WEEK} and sample choices added.`);
}

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
