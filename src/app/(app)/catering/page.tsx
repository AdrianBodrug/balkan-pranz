import { Download, Lock, Clock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { addDays, formatDate, formatDateTime, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getWeekStatus } from "@/lib/settings";
import { getWeekSummary } from "@/lib/reports";
import { MEAL_OPTIONS } from "@/lib/meals";
import type { DictKey } from "@/lib/i18n";
import { DayCounts } from "@/components/day-counts";
import { OptionDot } from "@/components/meal-visual";
import { WeekNav } from "@/components/week-nav";
import { btn, Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Comenzi" };

export default async function CateringPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await requireUser(["caterer"]);
  const { lang, t } = await getT();
  const param = (await searchParams).week;
  const week = param && isMonday(param) ? param : addDays(mondayOf(todayLocal()), 7);
  const [s, status] = await Promise.all([getWeekSummary(week), getWeekStatus(week)]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("cat.title")}
        subtitle={
          status.open ? (
            <span className="flex items-center gap-1.5 text-amber-700"><Clock className="size-4" />{t("cat.provisional", { when: formatDateTime(status.deadline, lang) })}</span>
          ) : (
            <span className="flex items-center gap-1.5 text-emerald-700"><Lock className="size-4" />{t("cat.finalNote")}</span>
          )
        }
        actions={
          <>
            <WeekNav week={week} base="/catering" lang={lang} t={t} />
            <a href={`/api/export/week?week=${week}`} className={btn("primary", "md")}>
              <Download className="size-4" /> {t("cat.export")}
            </a>
          </>
        }
      />
      <section>
        <h2 className="mb-2 font-semibold text-slate-900">{t("cat.perDay")}</h2>
        <DayCounts s={s} lang={lang} t={t} />
      </section>
      <section>
        <h2 className="mb-2 font-semibold text-slate-900">{t("cat.names")}</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {s.days.map((d) => (
            <Card key={d} className="p-4">
              <h3 className="mb-2 font-semibold text-slate-900 first-letter:uppercase">{formatDate(d, lang)}</h3>
              {s.closed[d] ? (
                <p className="text-sm text-slate-500">{t("order.closedDay")}</p>
              ) : (
                <div className="space-y-3">
                  {MEAL_OPTIONS.map((o) => {
                    const names = s.rows.filter((r) => r.cells[d]?.choice === o).map((r) => r.name);
                    if (!names.length) return null;
                    return (
                      <div key={o}>
                        <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                          <OptionDot option={o} /> {t(`opt.${o}` as DictKey)} <span className="text-slate-400">· {names.length}</span>
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{names.join(", ")}</p>
                      </div>
                    );
                  })}
                  {MEAL_OPTIONS.every((o) => !s.counts[d][o]) && <p className="text-sm text-slate-500">{t("cat.nobody")}</p>}
                </div>
              )}
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
