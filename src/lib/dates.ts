/** All business dates are plain "YYYY-MM-DD" strings in Chișinău local time. */
export const TZ = "Europe/Chisinau";

const pad = (n: number) => String(n).padStart(2, "0");

/** Current local date-time in Chișinău as "YYYY-MM-DDTHH:MM". */
export function nowLocal(d = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function todayLocal(): string {
  return nowLocal().slice(0, 10);
}

function toUTC(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(date: string, n: number): string {
  const d = toUTC(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

/** 0 = Monday … 6 = Sunday */
export function weekdayIndex(date: string): number {
  return (toUTC(date).getUTCDay() + 6) % 7;
}

export function mondayOf(date: string): string {
  return addDays(date, -weekdayIndex(date));
}

export function workDays(weekStart: string): string[] {
  return [0, 1, 2, 3, 4].map((i) => addDays(weekStart, i));
}

export function isValidDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fromUTC(toUTC(s)) === s;
}

export function isMonday(s: string) {
  return isValidDate(s) && weekdayIndex(s) === 0;
}

export function monthDays(month: string): string[] {
  // month = "YYYY-MM"
  const first = `${month}-01`;
  const out: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) out.push(d);
  return out;
}

export function currentMonth(): string {
  return todayLocal().slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

type Lang = "ro" | "ru" | "en";
const LOCALE: Record<Lang, string> = { ro: "ro-MD", ru: "ru-RU", en: "en-GB" };
/** Intl locale for the interface language. */
export const localeFor = (lang: Lang) => LOCALE[lang];

export function formatDate(
  date: string,
  lang: Lang,
  opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" },
) {
  return new Intl.DateTimeFormat(LOCALE[lang], { ...opts, timeZone: "UTC" }).format(toUTC(date));
}

export function formatDateTime(local: string, lang: Lang) {
  // local = "YYYY-MM-DDTHH:MM"
  const day = formatDate(local.slice(0, 10), lang, { weekday: "long", day: "numeric", month: "long" });
  return `${day}, ${local.slice(11, 16)}`;
}

export function formatWeekRange(weekStart: string, lang: Lang) {
  const end = addDays(weekStart, 4);
  const sameMonth = weekStart.slice(5, 7) === end.slice(5, 7);
  const a = formatDate(weekStart, lang, sameMonth ? { day: "numeric" } : { day: "numeric", month: "long" });
  const b = formatDate(end, lang, { day: "numeric", month: "long", year: "numeric" });
  return `${a} – ${b}`;
}

export function formatMonth(month: string, lang: Lang) {
  const s = formatDate(`${month}-01`, lang, { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
