import { Download, Lock, Clock, TriangleAlert } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { addDays, formatDate, formatDateTime, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getWeekStatus } from "@/lib/settings";
import { dietNotesForWeek, getWeekSummary } from "@/lib/reports";
import { optionName } from "@/lib/meals";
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
  const notes = dietNotesForWeek(s);
  const noteOf = new Map(s.rows.filter((r) => r.dietNote).map((r) => [r.name, r.dietNote!]));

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
      {notes.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
            <TriangleAlert className="size-4 text-amber-600" /> {t("diet.title")}
          </h2>
          <Card className="divide-y divide-slate-100">
            {notes.map((n) => (
              <div key={n.name} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                <span className="font-medium text-slate-900">{n.name}</span>
                <span className="text-amber-800">{n.note}</span>
                <span className="text-xs text-slate-500">{n.days.map((d) => formatDate(d, lang, { weekday: "short" })).join(", ")}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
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
                  {s.options.map((opt) => {
                    const o = opt.key;
                    const names = s.rows
                      .filter((r) => r.cells[d]?.choice === o || (r.cells[d]?.extras ?? []).includes(o))
                      .map((r) => r.name);
                    const guests = s.guests.filter((g) => g.date === d && g.choice === o);
                    if (!names.length && !guests.length) return null;
                    return (
                      <div key={o}>
                        <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                          <OptionDot option={o} opt={opt} /> {optionName(opt, o, lang, t)}
                          {opt.kind === "extra" && " +"} <span className="text-slate-400">· {s.counts[d][o]}</span>
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">
                          {names.map((nm, i) => (
                            <span key={nm}>
                              {i > 0 && ", "}
                              {noteOf.has(nm) ? (
                                <span className="font-medium text-amber-800" title={noteOf.get(nm)}>
                                  {nm} ⚠
                                </span>
                              ) : (
                                nm
                              )}
                            </span>
                          ))}
                          {guests.map((g, i) => (
                            <span key={`g${g.id}`} className="italic text-slate-700" title={g.note ?? undefined}>
                              {(names.length > 0 || i > 0) && ", "}
                              {t("guest.prefix")}: {g.name}
                              {g.quantity > 1 && ` ×${g.quantity}`}
                              {g.note && " ⚠"}
                            </span>
                          ))}
                        </p>
                      </div>
                    );
                  })}
                  {s.options.every((o) => !s.counts[d][o.key]) && <p className="text-sm text-slate-500">{t("cat.nobody")}</p>}
                </div>
              )}
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
