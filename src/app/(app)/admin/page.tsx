import { Download } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { formatDietRestrictions } from "@/lib/diet";
import { getT } from "@/lib/i18n/server";
import { addDays, formatDateTime, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getWeekStatus } from "@/lib/settings";
import { getWeekSummary } from "@/lib/reports";
import { DayCounts } from "@/components/day-counts";
import { WeekNav } from "@/components/week-nav";
import { btn, PageHeader } from "@/components/ui";
import { AdminWeek } from "./admin-week";
import { GuestsPanel } from "./guests-panel";

export const metadata = { title: "Prezentare" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await requireUser(STAFF_ROLES);
  const { lang, t } = await getT();
  const param = (await searchParams).week;
  const week = param && isMonday(param) ? param : addDays(mondayOf(todayLocal()), 7);
  const [s, status] = await Promise.all([getWeekSummary(week), getWeekStatus(week)]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("admin.overview")}
        subtitle={
          status.open ? (
            <span className="text-emerald-700">{t("admin.weekOpen", { when: formatDateTime(status.deadline, lang) })}</span>
          ) : (
            <span>{t("admin.weekClosed")}</span>
          )
        }
        actions={
          <>
            <WeekNav week={week} base="/admin" lang={lang} t={t} />
            <a href={`/api/export/week?week=${week}`} className={btn("secondary", "md")}>
              <Download className="size-4" /> {t("admin.export")}
            </a>
          </>
        }
      />
      <AdminWeek key={week} days={s.days} closed={s.closed} rows={s.rows.map((row) => ({ ...row, dietNote: formatDietRestrictions(row.dietRestrictions, row.dietNote, t) }))} options={s.options} guestMeals={s.guests.reduce((a, g) => a + g.quantity, 0)} counts={s.counts}>
        {/* Too wide for a phone; the phone day view below shows the day's counts instead. */}
        <section className="max-md:hidden">
          <h2 className="mb-2 font-semibold text-slate-900">{t("admin.perDay")}</h2>
          <DayCounts s={s} lang={lang} t={t} />
        </section>
        <GuestsPanel key={`guests-${week}`} days={s.days} closed={s.closed} options={s.options} guests={s.guests} />
      </AdminWeek>
    </div>
  );
}
