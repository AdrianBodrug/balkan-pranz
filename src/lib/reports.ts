import "server-only";
import ExcelJS from "exceljs";
import type { Choice, MealOption } from "./db/schema";
import { addDays, formatDate, formatMonth, formatWeekRange, monthDays, weekdayIndex, workDays } from "./dates";
import { fullName, getEaters, getOrders, getWeekMenu, type OrderCell } from "./data";
import { MEAL_OPTIONS } from "./meals";
import { makeT, type DictKey, type Lang } from "./i18n";
import type { AppSettings } from "./settings";

export type WeekSummary = Awaited<ReturnType<typeof getWeekSummary>>;

export async function getWeekSummary(week: string) {
  const days = workDays(week);
  const [people, orders, menu] = await Promise.all([getEaters(), getOrders(days[0], days[4]), getWeekMenu(week)]);
  const closed = Object.fromEntries(menu.map((d) => [d.date, d.closed]));
  const counts: Record<string, Record<Choice, number>> = {};
  for (const d of days) counts[d] = { standard: 0, obisnuit: 0, dieta: 0, post: 0, absent: 0 };
  const rows = people.map((p) => {
    const cells: Record<string, OrderCell | undefined> = orders.get(p.id) ?? {};
    for (const d of days) {
      const c = cells[d];
      if (c && !closed[d]) counts[d][c.choice]++;
    }
    return { id: p.id, name: fullName(p), department: p.department, cells };
  });
  return { week, days, closed, rows, counts };
}

const FILL: Record<MealOption, string> = { standard: "FFDCE8F8", obisnuit: "FFFDECC8", dieta: "FFCCF0E8", post: "FFE4F3CC" };
const BRAND = "FF0B4EA2";

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  row.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } }));
}

const thin = { style: "thin" as const, color: { argb: "FFCBD5E1" } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

/** Excel in the same layout as the paper form: one row per person, 4 columns per day, ✓ marks. */
export async function weekWorkbook(s: WeekSummary, lang: Lang) {
  const t = makeT(lang);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Prânz Balkan";
  const optLabel = (o: Choice) => t(`opt.${o}` as DictKey);

  // Sheet 1: totals (what the kitchen needs)
  const tot = wb.addWorksheet(lang === "ru" ? "Итого" : "Total", { views: [{ state: "frozen", ySplit: 3 }] });
  tot.addRow([`${t("company")} — ${formatWeekRange(s.week, lang)}`]).font = { bold: true, size: 14 };
  tot.addRow([]);
  const h = tot.addRow(["", ...MEAL_OPTIONS.map(optLabel), t("admin.total"), t("optShort.absent")]);
  styleHeader(h);
  for (const d of s.days) {
    const c = s.counts[d];
    const label = formatDate(d, lang, { weekday: "long", day: "numeric", month: "long" });
    const r = s.closed[d]
      ? tot.addRow([label, t("order.closedDay")])
      : tot.addRow([label, ...MEAL_OPTIONS.map((o) => c[o]), MEAL_OPTIONS.reduce((a, o) => a + c[o], 0), c.absent]);
    r.eachCell((cell) => (cell.border = border));
  }
  const sum = tot.addRow([
    t("admin.total"),
    ...MEAL_OPTIONS.map((o) => s.days.reduce((a, d) => a + (s.closed[d] ? 0 : s.counts[d][o]), 0)),
    s.days.reduce((a, d) => a + (s.closed[d] ? 0 : MEAL_OPTIONS.reduce((b, o) => b + s.counts[d][o], 0)), 0),
  ]);
  sum.font = { bold: true };
  tot.getColumn(1).width = 26;
  for (let i = 2; i <= 7; i++) tot.getColumn(i).width = 14;

  // Sheet 2: the grid
  const g = wb.addWorksheet(lang === "ru" ? "Список" : "Listă", { views: [{ state: "frozen", xSplit: 1, ySplit: 2 }] });
  const r1 = g.addRow([t("admin.name"), ...s.days.flatMap((d) => [formatDate(d, lang, { day: "2-digit", month: "2-digit", weekday: "long" }), "", "", ""])]);
  const r2 = g.addRow(["", ...s.days.flatMap(() => MEAL_OPTIONS.map(optLabel))]);
  styleHeader(r1);
  styleHeader(r2);
  g.mergeCells(1, 1, 2, 1);
  s.days.forEach((_, i) => g.mergeCells(1, 2 + i * 4, 1, 5 + i * 4));
  for (const row of s.rows) {
    const r = g.addRow([row.name, ...s.days.flatMap((d) => MEAL_OPTIONS.map((o) => (row.cells[d]?.choice === o && !s.closed[d] ? "✓" : "")))]);
    r.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.border = border;
      if (col > 1) {
        cell.alignment = { horizontal: "center" };
        if (cell.value) {
          const o = MEAL_OPTIONS[(col - 2) % 4];
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL[o] } };
          cell.font = { bold: true };
        }
      }
    });
  }
  const totalRow = g.addRow([t("admin.total"), ...s.days.flatMap((d) => MEAL_OPTIONS.map((o) => (s.closed[d] ? 0 : s.counts[d][o])))]);
  totalRow.font = { bold: true };
  totalRow.eachCell((c, col) => col > 1 && (c.alignment = { horizontal: "center" }));
  g.getColumn(1).width = 28;
  for (let i = 2; i <= 21; i++) g.getColumn(i).width = 10;
  g.getRow(2).height = 30;

  return wb;
}

export type MonthRow = {
  id: number;
  name: string;
  department: string | null;
  counts: Record<Choice, number>;
  meals: number;
  cost: number;
};

export async function getMonthReport(month: string, settings: AppSettings) {
  const days = monthDays(month).filter((d) => weekdayIndex(d) <= 4);
  const [people, orders] = await Promise.all([getEaters(), getOrders(days[0], days[days.length - 1])]);
  const closedSets = await Promise.all(
    [...new Set(days.map((d) => addDays(d, -weekdayIndex(d))))].map((w) => getWeekMenu(w)),
  );
  const closed = new Set(closedSets.flat().filter((d) => d.closed).map((d) => d.date));
  const rows: MonthRow[] = people.map((p) => {
    const counts: Record<Choice, number> = { standard: 0, obisnuit: 0, dieta: 0, post: 0, absent: 0 };
    for (const [date, cell] of Object.entries(orders.get(p.id) ?? {})) {
      if (date.startsWith(month) && !closed.has(date)) counts[cell.choice]++;
    }
    const meals = MEAL_OPTIONS.reduce((a, o) => a + counts[o], 0);
    const cost = MEAL_OPTIONS.reduce((a, o) => a + counts[o] * (settings.prices[o] || 0), 0);
    return { id: p.id, name: fullName(p), department: p.department, counts, meals, cost };
  });
  return { month, rows, workDays: days.filter((d) => !closed.has(d)).length };
}

export async function monthWorkbook(r: Awaited<ReturnType<typeof getMonthReport>>, lang: Lang, hasPrices: boolean) {
  const t = makeT(lang);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(formatMonth(r.month, lang).slice(0, 31), { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }] });
  ws.addRow([`${t("rep.title")} — ${formatMonth(r.month, lang)}`]).font = { bold: true, size: 14 };
  ws.addRow([]);
  const header = [t("admin.name"), t("emp.department"), ...MEAL_OPTIONS.map((o) => t(`opt.${o}` as DictKey)), t("rep.meals"), t("optShort.absent")];
  if (hasPrices) header.push(t("rep.cost"));
  styleHeader(ws.addRow(header));
  for (const row of r.rows) {
    const vals: (string | number)[] = [row.name, row.department ?? "", ...MEAL_OPTIONS.map((o) => row.counts[o]), row.meals, row.counts.absent];
    if (hasPrices) vals.push(row.cost);
    ws.addRow(vals).eachCell({ includeEmpty: true }, (c) => (c.border = border));
  }
  const totals: (string | number)[] = [
    t("admin.total"),
    "",
    ...MEAL_OPTIONS.map((o) => r.rows.reduce((a, x) => a + x.counts[o], 0)),
    r.rows.reduce((a, x) => a + x.meals, 0),
    r.rows.reduce((a, x) => a + x.counts.absent, 0),
  ];
  if (hasPrices) totals.push(r.rows.reduce((a, x) => a + x.cost, 0));
  ws.addRow(totals).font = { bold: true };
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 18;
  for (let i = 3; i <= header.length; i++) ws.getColumn(i).width = 13;
  if (hasPrices) ws.getColumn(header.length).numFmt = "#,##0.00";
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
