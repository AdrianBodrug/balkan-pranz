import "server-only";
import ExcelJS from "exceljs";
import { formatDietRestrictions } from "./diet";
import { departmentId, departmentName } from "./departments";
import { formatDate, formatMonth, formatWeekRange, mondayOf, monthDays, weekdayIndex, workDays } from "./dates";
import { fullName, getEaters, getOrders, getWeekMenu, type OrderCell } from "./data";
import { ABSENT, isBuiltin, isOfferedOn, optionName, variantName, type WeekOption } from "./meals";
import { getWeekOptions, getWeekOptionsMap } from "./week-options";
import { getGuestMeals } from "./guests";
import { makeT, type Lang } from "./i18n";
import type { AppSettings } from "./settings";

export type WeekSummary = Awaited<ReturnType<typeof getWeekSummary>>;

/** Everyone's choices for a week, with per-day counts for each of that week's options (mains + extras) and absences. */
export async function getWeekSummary(week: string) {
  const days = workDays(week);
  const [people, orders, menu, { options }, allGuests] = await Promise.all([
    getEaters({ from: days[0], to: days[4] }),
    getOrders(days[0], days[4]),
    getWeekMenu(week),
    getWeekOptions(week),
    getGuestMeals(days[0], days[4]),
  ]);
  const closed = Object.fromEntries(menu.map((d) => [d.date, d.closed]));
  const optionsByDay = new Map(days.map((d) => [d, new Map(options.filter((o) => isOfferedOn(o, d)).map((o) => [o.key, o.kind]))]));
  const counts: Record<string, Record<string, number>> = {};
  for (const d of days) counts[d] = Object.fromEntries([...options.map((o) => [o.key, 0]), [ABSENT, 0]]);
  /** date → extra key → type key ("" = no type recorded) → count, for extras with types (bread). */
  const variantCounts: Record<string, Record<string, Record<string, number>>> = {};
  for (const d of days) variantCounts[d] = {};
  const rows = people.map((p) => {
    const cells: Record<string, OrderCell | undefined> = orders.get(p.id) ?? {};
    for (const d of days) {
      const c = cells[d];
      if (!c || closed[d]) continue;
      if (c.choice === ABSENT || optionsByDay.get(d)?.get(c.choice) === "main") counts[d][c.choice]++;
      for (const x of c.extras ?? []) {
        if (optionsByDay.get(d)?.get(x) !== "extra") continue;
        counts[d][x]++;
        const v = c.variants?.[x] ?? "";
        const per = (variantCounts[d][x] ??= {});
        per[v] = (per[v] ?? 0) + 1;
      }
    }
    return { id: p.id, name: fullName(p), department: p.department, dietNote: p.dietNote, dietRestrictions: p.dietRestrictions ?? [], cells };
  });
  // Guests count like everyone else, but only on open days and for options the week offers.
  const guests = allGuests.filter((g) => !closed[g.date] && optionsByDay.get(g.date)?.get(g.choice) === "main");
  for (const g of guests) counts[g.date][g.choice] += g.quantity;
  return { week, days, closed, rows, counts, variantCounts, options, guests };
}

function comparePackingGroups(a: { key: string; name: string }, b: { key: string; name: string }, lang: Lang) {
  return Number(a.key === "guests") - Number(b.key === "guests")
    || Number(a.key === "unassigned") - Number(b.key === "unassigned")
    || a.name.localeCompare(b.name, lang);
}

/** Packing quantities and dietary notes without account or guest identities. */
export function packingGroups(s: WeekSummary, day: string, lang: Lang, t: ReturnType<typeof makeT>) {
  if (s.closed[day]) return [];
  const groups = new Map<string, {
    key: string; name: string; total: number;
    items: Map<string, { key: string; count: number; notes: Map<string, number>; variants: Map<string, number> }>;
  }>();
  const offered = new Map(s.options.filter((o) => isOfferedOn(o, day)).map((o) => [o.key, o]));
  function add(groupKey: string, groupName: string, key: string, count: number, note?: string | null, variant?: string) {
    const option = offered.get(key);
    if (!option) return;
    const group = groups.get(groupKey) ?? { key: groupKey, name: groupName, total: 0, items: new Map() };
    groups.set(groupKey, group);
    const item = group.items.get(key) ?? { key, count: 0, notes: new Map(), variants: new Map() };
    group.items.set(key, item);
    item.count += count;
    if (option.kind === "main") group.total += count;
    if (note) item.notes.set(note, (item.notes.get(note) ?? 0) + count);
    if (option.variants?.length) {
      const type = option.variants.find((v) => v.key === variant)?.key ?? "";
      item.variants.set(type, (item.variants.get(type) ?? 0) + count);
    }
  }
  for (const row of s.rows) {
    const cell = row.cells[day];
    if (!cell || offered.get(cell.choice)?.kind !== "main") continue;
    const department = departmentId(row.department) ?? row.department;
    const group = department ? `dept:${department}` : "unassigned";
    const name = departmentName(department, t);
    add(group, name, cell.choice, 1, formatDietRestrictions(row.dietRestrictions ?? [], row.dietNote, t));
    for (const key of cell.extras ?? []) {
      if (offered.get(key)?.kind === "extra") add(group, name, key, 1, null, cell.variants?.[key]);
    }
  }
  for (const guest of s.guests) {
    if (guest.date === day) add("guests", t("guest.rowName"), guest.choice, guest.quantity, guest.note);
  }
  return [...groups.values()]
    .sort((a, b) => comparePackingGroups(a, b, lang))
    .map(({ items, ...group }) => ({
      ...group,
      items: s.options.flatMap((option) => {
        const item = items.get(option.key);
        if (!item) return [];
        return [{
          key: item.key,
          count: item.count,
          notes: Array.from(item.notes, ([text, count]) => ({ text, count })),
          variants: Array.from(item.variants, ([key, count]) => ({ key, count })),
        }];
      }),
    }));
}

/** One line per meal, department and restriction set, with the count on each day. */
export function weeklyPackingNotes(days: string[], groupsByDay: Record<string, ReturnType<typeof packingGroups>>) {
  const notes = new Map<string, {
    group: string; option: string; text: string; servings: { day: string; count: number }[];
  }>();
  for (const day of days) {
    for (const group of groupsByDay[day]) {
      for (const item of group.items) {
        for (const { text, count } of item.notes) {
          const key = JSON.stringify([group.key, item.key, text]);
          const note = notes.get(key) ?? { group: group.name, option: item.key, text, servings: [] };
          note.servings.push({ day, count });
          notes.set(key, note);
        }
      }
    }
  }
  return [...notes.values()];
}

/**
 * Totals columns for a week: each option, except that an extra with types (bread) gets one column
 * per type ("Pâine: Albă" …) and, if some choices have no type, one "Pâine: —" column.
 */
export function countColumns(s: WeekSummary, lang: Lang, t: ReturnType<typeof makeT>) {
  const opts = [...s.options.filter((o) => o.kind === "main"), ...s.options.filter((o) => o.kind === "extra")];
  const cols: { label: string; option: WeekOption; count: (d: string) => number }[] = [];
  for (const o of opts) {
    const base = optionName(o, o.key, lang, t) + (o.kind === "extra" ? " (+)" : "");
    if (o.kind === "extra" && o.variants?.length) {
      for (const v of o.variants)
        cols.push({ label: `${optionName(o, o.key, lang, t)}: ${variantName(v, lang)}`, option: o, count: (d) => s.variantCounts[d]?.[o.key]?.[v.key] ?? 0 });
      const known = new Set(o.variants.map((v) => v.key));
      const other = (d: string) => Object.entries(s.variantCounts[d]?.[o.key] ?? {}).reduce((a, [k, n]) => a + (known.has(k) ? 0 : n), 0);
      if (s.days.some((d) => other(d) > 0)) cols.push({ label: `${optionName(o, o.key, lang, t)}: —`, option: o, count: other });
    } else cols.push({ label: base, option: o, count: (d) => s.counts[d][o.key] });
  }
  return cols;
}

const BUILTIN_FILL: Record<string, string> = { standard: "FFDCE8F8", obisnuit: "FFFDECC8", dieta: "FFCCF0E8", post: "FFE4F3CC" };
const EXTRA_FILL = ["FFEDE4FB", "FFFCE4EC", "FFDDF4F8", "FFFDE9D9", "FFF8E1F6"];
const fillFor = (o: WeekOption) => BUILTIN_FILL[o.key] ?? EXTRA_FILL[o.colorIndex % EXTRA_FILL.length];
const BRAND = "FF043B94";

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  row.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } }));
}

const thin = { style: "thin" as const, color: { argb: "FFCBD5E1" } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

/** Weekly totals, plus either anonymous packing tables or the staff order grid. */
export async function weekWorkbook(s: WeekSummary, lang: Lang, audience: "staff" | "catering") {
  const t = makeT(lang);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Prânz Balkan";
  const opts = [...s.options.filter((o) => o.kind === "main"), ...s.options.filter((o) => o.kind === "extra")];
  const mains = opts.filter((o) => o.kind === "main");
  const label = (o: WeekOption) => optionName(o, o.key, lang, t) + (o.kind === "extra" ? " (+)" : "");
  const dayMeals = (d: string) => mains.reduce((a, o) => a + s.counts[d][o.key], 0);

  // Sheet 1: totals (what the kitchen needs)
  const tot = wb.addWorksheet(lang === "ru" ? "Итого" : "Total", { views: [{ state: "frozen", ySplit: 3 }] });
  tot.addRow([`${t("company")} — ${formatWeekRange(s.week, lang)}`]).font = { bold: true, size: 14 };
  tot.addRow([]);
  const cols = countColumns(s, lang, t);
  styleHeader(tot.addRow(["", ...cols.map((c) => c.label), t("admin.total"), t("optShort.absent")]));
  for (const d of s.days) {
    const dayLabel = formatDate(d, lang, { weekday: "long", day: "numeric", month: "long" });
    const r = s.closed[d]
      ? tot.addRow([dayLabel, t("order.closedDay")])
      : tot.addRow([dayLabel, ...cols.map((c) => isOfferedOn(c.option, d) ? c.count(d) : "—"), dayMeals(d), s.counts[d][ABSENT]]);
    r.eachCell((cell) => (cell.border = border));
  }
  const sum = tot.addRow([
    t("admin.total"),
    ...cols.map((c) => s.days.reduce((a, d) => a + (s.closed[d] ? 0 : c.count(d)), 0)),
    s.days.reduce((a, d) => a + (s.closed[d] ? 0 : dayMeals(d)), 0),
  ]);
  sum.font = { bold: true };
  tot.getColumn(1).width = 26;
  for (let i = 2; i <= cols.length + 3; i++) tot.getColumn(i).width = 14;

  if (audience === "catering") {
    const sheet = wb.addWorksheet(t("cat.names"));
    sheet.columns = [24, 24, 12, 30, 48].map((width) => ({ width }));
    const headings = [t("set.date"), t("guest.option"), t("guest.quantity"), t("var.title"), t("diet.title")];
    const sections = new Map<string, { key: string; name: string; rows: (string | number)[][] }>();
    const optionsByKey = new Map(opts.map((option) => [option.key, option]));
    for (const day of s.days) {
      for (const group of packingGroups(s, day, lang, t)) {
        const section = sections.get(group.key) ?? { key: group.key, name: group.name, rows: [] };
        sections.set(group.key, section);
        for (const item of group.items) {
          const option = optionsByKey.get(item.key)!;
          const variants = item.variants.map(({ key, count }) => `${count} × ${variantName(option.variants?.find((v) => v.key === key), lang)}`);
          const notes = item.notes.map(({ text, count }) => `${count} × ${text}`);
          section.rows.push([formatDate(day, lang), label(option), item.count, variants.join("\n"), notes.join("\n")]);
        }
      }
    }
    if (!sections.size) styleHeader(sheet.addRow(headings));
    for (const section of [...sections.values()].sort((a, b) => comparePackingGroups(a, b, lang))) {
      const title = sheet.addRow([section.name]);
      sheet.mergeCells(title.number, 1, title.number, headings.length);
      title.font = { bold: true, size: 14, color: { argb: BRAND } };
      title.height = 22;
      styleHeader(sheet.addRow(headings));
      for (const values of section.rows) {
        const row = sheet.addRow(values);
        row.alignment = { vertical: "top", wrapText: true };
        row.eachCell((cell) => (cell.border = border));
      }
      sheet.addRow([]);
    }
    return wb;
  }

  // Sheet 2: the grid
  const n = opts.length;
  const g = wb.addWorksheet(({ ro: "Listă", ru: "Список", en: "List" } as const)[lang], { views: [{ state: "frozen", xSplit: 1, ySplit: 2 }] });
  const noteCol = 2 + n * s.days.length;
  const deptCol = noteCol + 1;
  const r1 = g.addRow([
    t("admin.name"),
    ...s.days.flatMap((d) => [formatDate(d, lang, { day: "2-digit", month: "2-digit", weekday: "long" }), ...Array(n - 1).fill("")]),
    t("diet.short"),
    t("emp.department"),
  ]);
  const r2 = g.addRow(["", ...s.days.flatMap(() => opts.map(label)), "", ""]);
  styleHeader(r1);
  styleHeader(r2);
  g.mergeCells(1, 1, 2, 1);
  g.mergeCells(1, noteCol, 2, noteCol);
  g.mergeCells(1, deptCol, 2, deptCol);
  if (n > 1) s.days.forEach((_, i) => g.mergeCells(1, 2 + i * n, 1, 1 + (i + 1) * n));
  for (const row of s.rows) {
    const r = g.addRow([
      row.name,
      ...s.days.flatMap((d) =>
        opts.map((o) => {
          const c = row.cells[d];
          if (!c || s.closed[d] || !isOfferedOn(o, d)) return "";
          if (c.choice === o.key) return "✓";
          if (!(c.extras ?? []).includes(o.key)) return "";
          // Extras with types show the type (e.g. "Albă") instead of a tick.
          return o.variants?.length ? variantName(o.variants.find((v) => v.key === c.variants?.[o.key]), lang) : "✓";
        }),
      ),
      formatDietRestrictions(row.dietRestrictions ?? [], row.dietNote, t),
      departmentName(row.department, t),
    ]);
    r.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.border = border;
      if (col === noteCol) {
        if (cell.value) cell.font = { color: { argb: "FFB45309" } };
      } else if (col > 1 && col < noteCol) {
        cell.alignment = { horizontal: "center" };
        if (cell.value) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillFor(opts[(col - 2) % n]) } };
          cell.font = { bold: true };
        }
      }
    });
  }
  for (const guest of s.guests) {
    const r = g.addRow([
      `${t("guest.prefix")}: ${guest.name}`,
      ...s.days.flatMap((d) => opts.map((o) => (d === guest.date && o.key === guest.choice ? (guest.quantity > 1 ? guest.quantity : "✓") : ""))),
      guest.note ?? "",
      t("guest.rowName"),
    ]);
    r.font = { italic: true };
    r.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.border = border;
      if (col > 1 && col < noteCol) {
        cell.alignment = { horizontal: "center" };
        if (cell.value) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillFor(opts[(col - 2) % n]) } };
      }
    });
  }
  const totalRow = g.addRow([t("admin.total"), ...s.days.flatMap((d) => opts.map((o) => (s.closed[d] ? 0 : s.counts[d][o.key])))]);
  totalRow.font = { bold: true };
  totalRow.eachCell((c, col) => col > 1 && (c.alignment = { horizontal: "center" }));
  g.getColumn(1).width = 28;
  for (let i = 2; i <= 1 + n * 5; i++) g.getColumn(i).width = 10;
  g.getColumn(noteCol).width = 36;
  g.getColumn(deptCol).width = 24;
  g.getRow(2).height = 30;

  return wb;
}

export type MonthColumn = { key: string; kind: "main" | "extra"; option: WeekOption };
export type MonthRow = {
  id: number;
  name: string;
  department: string | null;
  counts: Record<string, number>;
  meals: number;
  cost: number;
  /** The one row that sums up all guest meals of the month. */
  guest?: boolean;
};

/**
 * Lunches per person for a month. Columns are the four standard options plus any option added in
 * that month's weeks (an option copied week to week keeps its key, so it stays one column).
 * Cost: the option's own price for that week, else the Settings price for standard options.
 */
export async function getMonthReport(month: string, settings: AppSettings) {
  const days = monthDays(month).filter((d) => weekdayIndex(d) <= 4);
  const weeks = [...new Set(days.map(mondayOf))];
  const [people, orders, optsByWeek, menus, guests] = await Promise.all([
    getEaters({ from: days[0], to: days[days.length - 1] }),
    getOrders(days[0], days[days.length - 1]),
    getWeekOptionsMap(weeks),
    Promise.all(weeks.map((w) => getWeekMenu(w))),
    getGuestMeals(days[0], days[days.length - 1]),
  ]);
  const closed = new Set(menus.flat().filter((d) => d.closed).map((d) => d.date));

  const columns: MonthColumn[] = [];
  const seen = new Set<string>();
  const addCol = (o: WeekOption) => {
    if (seen.has(o.key)) return;
    seen.add(o.key);
    columns.push({ key: o.key, kind: o.kind, option: o });
  };
  for (const o of weeks.flatMap((w) => optsByWeek.get(w)!)) if (isBuiltin(o.key)) addCol(o);
  for (const o of weeks.flatMap((w) => optsByWeek.get(w)!)) if (!isBuiltin(o.key)) addCol(o);
  columns.sort((a, b) => Number(isBuiltin(b.key)) - Number(isBuiltin(a.key)) || (a.kind === b.kind ? 0 : a.kind === "main" ? -1 : 1));

  const optionFor = (date: string, key: string) => optsByWeek.get(mondayOf(date))?.find((x) => x.key === key && isOfferedOn(x, date));
  const priceOf = (date: string, key: string) => {
    const o = optionFor(date, key);
    if (o?.price != null) return o.price;
    return isBuiltin(key) ? settings.prices[key] || 0 : 0;
  };
  const isMain = (date: string, key: string) => optionFor(date, key)?.kind === "main";

  const rows: MonthRow[] = people.map((p) => {
    const counts: Record<string, number> = Object.fromEntries([...columns.map((c) => [c.key, 0]), [ABSENT, 0]]);
    let meals = 0;
    let cost = 0;
    for (const [date, cell] of Object.entries(orders.get(p.id) ?? {})) {
      if (!date.startsWith(month) || closed.has(date)) continue;
      if (cell.choice === ABSENT) {
        counts[ABSENT]++;
        continue;
      }
      if (!isMain(date, cell.choice)) continue;
      if (cell.choice in counts) counts[cell.choice]++;
      meals++;
      cost += priceOf(date, cell.choice);
      for (const x of cell.extras ?? []) {
        if (optionFor(date, x)?.kind !== "extra") continue;
        if (x in counts) counts[x]++;
        cost += priceOf(date, x);
      }
    }
    return { id: p.id, name: fullName(p), department: p.department, counts, meals, cost: Math.round(cost * 100) / 100 };
  });
  // All guest meals of the month as one extra row.
  const guestCounts: Record<string, number> = Object.fromEntries([...columns.map((c) => [c.key, 0]), [ABSENT, 0]]);
  let guestMeals = 0;
  let guestCost = 0;
  for (const g of guests) {
    if (closed.has(g.date) || !isMain(g.date, g.choice)) continue;
    if (g.choice in guestCounts) guestCounts[g.choice] += g.quantity;
    guestMeals += g.quantity;
    guestCost += priceOf(g.date, g.choice) * g.quantity;
  }
  if (guestMeals > 0)
    rows.push({ id: -1, name: "", department: null, counts: guestCounts, meals: guestMeals, cost: Math.round(guestCost * 100) / 100, guest: true });

  const hasPrices =
    Object.values(settings.prices).some((v) => v > 0) || weeks.some((w) => optsByWeek.get(w)!.some((o) => (o.price ?? 0) > 0));
  return { month, rows, columns, hasPrices, workDays: days.filter((d) => !closed.has(d)).length };
}

export async function monthWorkbook(r: Awaited<ReturnType<typeof getMonthReport>>, lang: Lang) {
  const t = makeT(lang);
  const label = (c: MonthColumn) => optionName(c.option, c.key, lang, t) + (c.kind === "extra" ? " (+)" : "");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(formatMonth(r.month, lang).slice(0, 31), { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }] });
  ws.addRow([`${t("rep.title")} — ${formatMonth(r.month, lang)}`]).font = { bold: true, size: 14 };
  ws.addRow([]);
  const header = [t("admin.name"), t("emp.department"), ...r.columns.map(label), t("rep.meals"), t("optShort.absent")];
  if (r.hasPrices) header.push(t("rep.cost"));
  styleHeader(ws.addRow(header));
  for (const row of r.rows) {
    const vals: (string | number)[] = [row.guest ? t("guest.rowName") : row.name, row.guest ? "" : departmentName(row.department, t), ...r.columns.map((c) => row.counts[c.key]), row.meals, row.counts[ABSENT]];
    if (r.hasPrices) vals.push(row.cost);
    ws.addRow(vals).eachCell({ includeEmpty: true }, (c) => (c.border = border));
  }
  const totals: (string | number)[] = [
    t("admin.total"),
    "",
    ...r.columns.map((c) => r.rows.reduce((a, x) => a + x.counts[c.key], 0)),
    r.rows.reduce((a, x) => a + x.meals, 0),
    r.rows.reduce((a, x) => a + x.counts[ABSENT], 0),
  ];
  if (r.hasPrices) totals.push(r.rows.reduce((a, x) => a + x.cost, 0));
  ws.addRow(totals).font = { bold: true };
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 18;
  for (let i = 3; i <= header.length; i++) ws.getColumn(i).width = 13;
  if (r.hasPrices) ws.getColumn(header.length).numFmt = "#,##0.00";
  return wb;
}

export async function xlsxResponse(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
