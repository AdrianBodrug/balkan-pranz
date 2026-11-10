import { Fragment } from "react";
import type { WeekSummary } from "@/lib/reports";
import { formatDate } from "@/lib/dates";
import { isOfferedOn, optionName, variantName } from "@/lib/meals";
import type { Lang, T } from "@/lib/i18n";
import { OptionDot } from "./meal-visual";
import { Card } from "./ui";

/** Day × option totals (what the kitchen has to cook). Extras are listed below the main options. */
export function DayCounts({ s, lang, t }: { s: WeekSummary; lang: Lang; t: T }) {
  const mains = s.options.filter((o) => o.kind === "main");
  const extras = s.options.filter((o) => o.kind === "extra");
  const dayTotal = (d: string) => mains.reduce((a, o) => a + s.counts[d][o.key], 0);
  const optTotal = (key: string) => s.days.reduce((a, d) => a + (s.closed[d] ? 0 : s.counts[d][key]), 0);
  const grand = s.days.reduce((a, d) => a + (s.closed[d] ? 0 : dayTotal(d)), 0);
  const row = (o: (typeof s.options)[number]) => (
    <tr key={o.key}>
      <td className="px-4 py-2.5">
        <span className="flex items-center gap-2 font-medium text-slate-800">
          <OptionDot option={o.key} opt={o} /> {optionName(o, o.key, lang, t)}
          {o.kind === "extra" && <span className="rounded bg-slate-100 px-1.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">extra</span>}
        </span>
      </td>
      {s.days.map((d) => (
        <td key={d} className="px-3 py-2.5 text-center text-base font-semibold tabular-nums text-slate-900">
          {s.closed[d] || !isOfferedOn(o, d) ? <span className="text-slate-300">—</span> : s.counts[d][o.key] || <span className="text-slate-300">0</span>}
        </td>
      ))}
      <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-slate-700">{optTotal(o.key)}</td>
    </tr>
  );
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <th className="px-4 py-3 font-semibold">{t("admin.filterOption")}</th>
              {s.days.map((d) => (
                <th key={d} className="px-3 py-3 text-center font-semibold">
                  {formatDate(d, lang, { weekday: "short", day: "numeric" })}
                </th>
              ))}
              <th className="px-4 py-3 text-center font-semibold">{t("admin.total")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {mains.map(row)}
            <tr className="bg-brand-50/60">
              <td className="px-4 py-3 font-semibold text-brand-800">{t("admin.total")}</td>
              {s.days.map((d) => (
                <td key={d} className="px-3 py-3 text-center text-base font-bold tabular-nums text-brand-800">
                  {s.closed[d] ? "—" : dayTotal(d)}
                </td>
              ))}
              <td className="px-4 py-3 text-center text-base font-bold tabular-nums text-brand-800">{grand}</td>
            </tr>
            {extras.map((o) => (
              <Fragment key={o.key}>
                {row(o)}
                {/* Extras with types (bread): one indented row per type. */}
                {(o.variants ?? []).map((v) => (
                  <tr key={`${o.key}-${v.key}`} className="text-slate-600">
                    <td className="py-1.5 pr-4 pl-10 text-sm">{variantName(v, lang)}</td>
                    {s.days.map((d) => {
                      const n = s.variantCounts[d]?.[o.key]?.[v.key] ?? 0;
                      return (
                        <td key={d} className="px-3 py-1.5 text-center tabular-nums">
                          {s.closed[d] || !isOfferedOn(o, d) ? <span className="text-slate-300">—</span> : n || <span className="text-slate-300">0</span>}
                        </td>
                      );
                    })}
                    <td className="px-4 py-1.5 text-center tabular-nums">
                      {s.days.reduce((a, d) => a + (s.closed[d] ? 0 : (s.variantCounts[d]?.[o.key]?.[v.key] ?? 0)), 0)}
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
