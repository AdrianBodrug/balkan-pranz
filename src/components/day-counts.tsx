import type { WeekSummary } from "@/lib/reports";
import { formatDate } from "@/lib/dates";
import { MEAL_OPTIONS } from "@/lib/meals";
import type { DictKey, Lang, T } from "@/lib/i18n";
import { OptionDot } from "./meal-visual";
import { Card } from "./ui";

/** Day × option totals table (what the kitchen has to cook). */
export function DayCounts({ s, lang, t }: { s: WeekSummary; lang: Lang; t: T }) {
  const dayTotal = (d: string) => MEAL_OPTIONS.reduce((a, o) => a + s.counts[d][o], 0);
  const optTotal = (o: (typeof MEAL_OPTIONS)[number]) => s.days.reduce((a, d) => a + (s.closed[d] ? 0 : s.counts[d][o]), 0);
  const grand = s.days.reduce((a, d) => a + (s.closed[d] ? 0 : dayTotal(d)), 0);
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
            {MEAL_OPTIONS.map((o) => (
              <tr key={o}>
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    <OptionDot option={o} /> {t(`opt.${o}` as DictKey)}
                  </span>
                </td>
                {s.days.map((d) => (
                  <td key={d} className="px-3 py-2.5 text-center text-base font-semibold tabular-nums text-slate-900">
                    {s.closed[d] ? <span className="text-slate-300">—</span> : s.counts[d][o] || <span className="text-slate-300">0</span>}
                  </td>
                ))}
                <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-slate-700">{optTotal(o)}</td>
              </tr>
            ))}
            <tr className="bg-brand-50/60">
              <td className="px-4 py-3 font-semibold text-brand-800">{t("admin.total")}</td>
              {s.days.map((d) => (
                <td key={d} className="px-3 py-3 text-center text-base font-bold tabular-nums text-brand-800">
                  {s.closed[d] ? "—" : dayTotal(d)}
                </td>
              ))}
              <td className="px-4 py-3 text-center text-base font-bold tabular-nums text-brand-800">{grand}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}
