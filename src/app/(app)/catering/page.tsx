import { Download, Lock, Clock, TriangleAlert } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { addDays, formatDate, formatDateTime, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getWeekStatus } from "@/lib/settings";
import { packingGroups, getWeekSummary, weeklyPackingNotes } from "@/lib/reports";
import { DayCounts } from "@/components/day-counts";
import { DayPacking } from "@/components/day-names";
import { WeekNav } from "@/components/week-nav";
import { optionName } from "@/lib/meals";
import { btn, Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Comenzi" };

export default async function CateringPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await requireUser(["caterer"]);
  const { lang, t } = await getT();
  const param = (await searchParams).week;
  const week = param && isMonday(param) ? param : addDays(mondayOf(todayLocal()), 7);
  const [s, status] = await Promise.all([getWeekSummary(week), getWeekStatus(week)]);
  const groupsByDay = Object.fromEntries(s.days.map((day) => [day, packingGroups(s, day, lang, t)]));
  const notes = weeklyPackingNotes(s.days, groupsByDay);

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
      {/* The whole-week table is too wide for a phone; there the day view below shows each day's counts. */}
      <section className="hidden md:block">
        <h2 className="mb-2 font-semibold text-slate-900">{t("cat.perDay")}</h2>
        <DayCounts s={s} lang={lang} t={t} />
      </section>
      {notes.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
            <TriangleAlert className="size-4 text-amber-600" /> {t("diet.title")}
          </h2>
          <Card className="divide-y divide-slate-100">
            {notes.map((n) => (
              <div key={JSON.stringify([n.group, n.option, n.text, n.servings])} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                <span className="font-medium text-slate-900">{optionName(s.options.find((o) => o.key === n.option), n.option, lang, t)}</span>
                <span className="text-amber-800">{n.text}</span>
                <span className="text-xs text-slate-500">{n.group} · {n.servings.map(({ day, count }) =>
                  `${formatDate(day, lang, { weekday: "short", day: "numeric" })} (${count}×)`,
                ).join(", ")}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
      <section>
        <h2 className="mb-2 font-semibold text-slate-900 print:hidden">{t("cat.names")}</h2>
        <DayPacking
          key={week}
          days={s.days}
          closed={s.closed}
          options={s.options}
          groupsByDay={groupsByDay}
        />
      </section>
    </div>
  );
}
