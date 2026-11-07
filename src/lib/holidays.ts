/**
 * Moldovan public holidays (Codul muncii, art. 111) plus the Chișinău city day.
 * They are added to "closed days" automatically, once per year. Accounting can still remove one
 * (e.g. if the company works that day); a removed holiday is not added again for that year.
 * Plain module (no Next.js imports) so scripts can use it too.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { addDays, todayLocal, weekdayIndex } from "./dates";

const pad = (n: number) => String(n).padStart(2, "0");

/** Orthodox Easter Sunday (Gregorian date), valid 1900–2099. */
export function orthodoxEaster(year: number): string {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  return addDays(`${year}-${pad(month)}-${pad(day)}`, 13); // Julian → Gregorian
}

export function moldovaHolidays(year: number): { date: string; label: string }[] {
  const easter = orthodoxEaster(year);
  const fixed: [string, string][] = [
    ["01-01", "Anul Nou"],
    ["01-07", "Crăciunul (stil vechi)"],
    ["01-08", "Crăciunul (stil vechi)"],
    ["03-08", "Ziua Internațională a Femeii"],
    ["05-01", "Ziua Muncii"],
    ["05-09", "Ziua Victoriei și Ziua Europei"],
    ["06-01", "Ziua Ocrotirii Copiilor"],
    ["08-27", "Ziua Independenței"],
    ["08-31", "Limba noastră"],
    ["10-14", "Hramul Chișinăului"],
    ["12-25", "Crăciunul (stil nou)"],
  ];
  return [
    ...fixed.map(([md, label]) => ({ date: `${year}-${md}`, label })),
    { date: addDays(easter, 1), label: "Paștele (luni)" },
    { date: addDays(easter, 8), label: "Paștele Blajinilor" },
  ]
    .filter((h) => weekdayIndex(h.date) <= 4) // weekends have no lunch anyway
    .sort((x, y) => x.date.localeCompare(y.date));
}

const SEEDED_KEY = "holidaysSeeded";
const done = new Set<number>();

/** Adds this year's and next year's holidays to closed days, once per year. Cheap after the first call. */
export async function ensureHolidays(): Promise<void> {
  const y = Number(todayLocal().slice(0, 4));
  const years = [y, y + 1].filter((x) => !done.has(x));
  if (!years.length) return;
  try {
    const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, SEEDED_KEY));
    const seeded = new Set<number>(Array.isArray(row?.value) ? (row.value as number[]) : []);
    const todo = years.filter((x) => !seeded.has(x));
    const today = todayLocal();
    for (const year of todo) {
      // Only future days: past days stay as they were, so old reports don't change.
      const rows = moldovaHolidays(year).filter((h) => h.date >= today);
      if (rows.length) await db.insert(schema.closedDays).values(rows).onConflictDoNothing();
      seeded.add(year);
    }
    if (todo.length) {
      const value = [...seeded].sort();
      await db
        .insert(schema.settings)
        .values({ key: SEEDED_KEY, value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
    }
    years.forEach((x) => done.add(x));
  } catch (err) {
    console.error("ensureHolidays failed", err);
  }
}
