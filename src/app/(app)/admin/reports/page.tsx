import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { getT } from "@/lib/i18n/server";
import { addMonths, currentMonth, formatMonth, localeFor } from "@/lib/dates";
import { getSettings } from "@/lib/settings";
import { getMonthReport } from "@/lib/reports";
import { optionName } from "@/lib/meals";
import { OptionDot } from "@/components/meal-visual";
import { btn, Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Rapoarte" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string; q?: string }> }) {
  await requireUser(STAFF_ROLES);
  const { lang, t } = await getT();
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : currentMonth();
  const settings = await getSettings();
  const r = await getMonthReport(month, settings);
  const hasPrices = r.hasPrices;
  const cols = r.columns;
  const rows = r.rows.filter((x) => x.meals > 0 || x.counts.absent > 0);
  const fmt = new Intl.NumberFormat(localeFor(lang), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const totals = {
    ...Object.fromEntries(cols.map((c) => [c.key, r.rows.reduce((a, x) => a + x.counts[c.key], 0)])),
    meals: r.rows.reduce((a, x) => a + x.meals, 0),
    absent: r.rows.reduce((a, x) => a + x.counts.absent, 0),
    cost: r.rows.reduce((a, x) => a + x.cost, 0),
  } as Record<string, number>;
  const arrow = "flex size-10 items-center justify-center rounded-xl bg-card text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50";

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("rep.title")}
        subtitle={t("rep.hint")}
        actions={
          <>
            <div className="flex items-center gap-2">
              <Link href={`?month=${addMonths(month, -1)}`} className={arrow} aria-label="‹"><ChevronLeft className="size-5" /></Link>
              <span className="min-w-36 text-center font-semibold text-slate-900">{formatMonth(month, lang)}</span>
              <Link href={`?month=${addMonths(month, 1)}`} className={arrow} aria-label="›"><ChevronRight className="size-5" /></Link>
            </div>
            <a href={`/api/export/month?month=${month}`} className={btn("primary", "md")}>
              <Download className="size-4" /> {t("rep.export")}
            </a>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">{t("rep.meals")}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{totals.meals}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">{t("rep.days")}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{r.workDays}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">{t("admin.absences")}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{totals.absent}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-slate-500">{t("rep.cost")}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {hasPrices ? fmt.format(totals.cost) : <Link href="/account?settings=open#staff-settings" className="text-base font-medium text-brand hover:underline">{t("nav.settings")} →</Link>}
          </div>
        </Card>
      </div>
      {/* Phones: one line per person instead of the wide table. */}
      <Card className="divide-y divide-slate-100 overflow-hidden md:hidden">
        {rows.map((x) => (
          <div key={x.id} className="flex items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className={`truncate text-sm font-medium text-slate-800 ${x.guest ? "italic" : ""}`}>{x.guest ? t("guest.rowName") : x.name}</p>
              <p className="truncate text-xs text-slate-500">
                {cols
                  .filter(({ key }) => x.counts[key])
                  .map(({ key, option }) => `${optionName(option, key, lang, t)} ${x.counts[key]}`)
                  .join(" · ")}
                {x.counts.absent ? ` · ${t("optShort.absent")} ${x.counts.absent}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold tabular-nums text-slate-900">{x.meals}</p>
              {hasPrices && <p className="text-xs tabular-nums text-slate-500">{fmt.format(x.cost)}</p>}
            </div>
          </div>
        ))}
        {rows.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-500">{t("admin.noResults")}</p>}
        {rows.length > 0 && (
          <div className="flex items-center gap-3 bg-brand-50/60 px-4 py-3 font-bold text-brand-800">
            <span className="flex-1 text-sm">{t("admin.total")}</span>
            <span className="text-right">
              <span className="block text-sm tabular-nums">{totals.meals}</span>
              {hasPrices && <span className="block text-xs tabular-nums">{fmt.format(totals.cost)}</span>}
            </span>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden max-md:hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <th className="px-4 py-3 text-left">{t("admin.name")}</th>
                {cols.map(({ key: o, option, kind }) => (
                  <th key={o} className="px-3 py-3 text-center">
                    <span className="inline-flex items-center gap-1.5"><OptionDot option={o} opt={option} />{optionName(option, o, lang, t)}{kind === "extra" && " +"}</span>
                  </th>
                ))}
                <th className="px-3 py-3 text-center">{t("rep.meals")}</th>
                <th className="px-3 py-3 text-center">{t("optShort.absent")}</th>
                {hasPrices && <th className="px-4 py-3 text-right">{t("rep.cost")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((x) => (
                <tr key={x.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap text-slate-800">{x.guest ? <span className="italic">{t("guest.rowName")}</span> : x.name}</td>
                  {cols.map(({ key: o }) => (
                    <td key={o} className="px-3 py-2.5 text-center tabular-nums">{x.counts[o] || <span className="text-slate-300">0</span>}</td>
                  ))}
                  <td className="px-3 py-2.5 text-center font-semibold tabular-nums">{x.meals}</td>
                  <td className="px-3 py-2.5 text-center tabular-nums text-slate-500">{x.counts.absent}</td>
                  {hasPrices && <td className="px-4 py-2.5 text-right tabular-nums">{fmt.format(x.cost)}</td>}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={cols.length + 4} className="px-4 py-10 text-center text-slate-500">{t("admin.noResults")}</td></tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="bg-brand-50/60 font-bold text-brand-800">
                  <td className="px-4 py-3">{t("admin.total")}</td>
                  {cols.map(({ key: o }) => <td key={o} className="px-3 py-3 text-center tabular-nums">{totals[o]}</td>)}
                  <td className="px-3 py-3 text-center tabular-nums">{totals.meals}</td>
                  <td className="px-3 py-3 text-center tabular-nums">{totals.absent}</td>
                  {hasPrices && <td className="px-4 py-3 text-right tabular-nums">{fmt.format(totals.cost)}</td>}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
    </div>
  );
}
