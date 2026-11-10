"use client";
import { useState } from "react";
import { ChevronDown, Printer, TriangleAlert } from "lucide-react";
import type { WeekSummary, packingGroups } from "@/lib/reports";
import { formatDate, todayLocal } from "@/lib/dates";
import { optionName, variantName } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { OptionDot } from "./meal-visual";
import { btn, Card } from "./ui";

type Props = Pick<WeekSummary, "days" | "closed" | "options"> & {
  groupsByDay: Record<string, ReturnType<typeof packingGroups>>;
};

export function DayPacking({ days, closed, options, groupsByDay }: Props) {
  const { t, lang } = useT();
  const openDays = days.filter((d) => !closed[d]);
  const today = todayLocal();
  const [day, setDay] = useState(() => openDays.find((d) => d >= today) ?? openDays[0] ?? days[0]);
  const [groupFilter, setGroupFilter] = useState("");
  const groups = groupsByDay[day];
  const lunchCount = (n: number) => n === 1 ? t("cat.oneMeal") : t("cat.dayMeals", { n });
  const selectedGroup = groups.find((group) => group.key === groupFilter);
  const shownGroups = selectedGroup ? [selectedGroup] : groups;

  return (
    <section data-print-area>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("cat.names")}>
          {days.map((d) => {
            const active = d === day;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setDay(d);
                  setGroupFilter("");
                }}
                className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-brand text-white" : "bg-card text-slate-600 ring-1 ring-slate-200 ring-inset hover:ring-brand-300"
                }`}
              >
                <span className="first-letter:uppercase">{formatDate(d, lang, { weekday: "short", day: "numeric" }).replace(".", "")}</span>
                {" "}
                <span className={`ml-1.5 tabular-nums ${active ? "text-brand-100" : "text-slate-400"}`}>{closed[d] ? "—" : groupsByDay[d].reduce((n, group) => n + group.total, 0)}</span>
              </button>
            );
          })}
        </div>
        {!closed[day] && (
          <div className="flex flex-wrap items-center gap-2">
            {groups.length > 0 && (
              <div className="relative max-w-full">
                <select
                  aria-label={t("emp.department")}
                  className={btn("secondary", "sm", "max-w-full cursor-pointer appearance-none pr-9")}
                  value={selectedGroup?.key ?? ""}
                  onChange={(e) => setGroupFilter(e.target.value)}
                >
                  <option value="">{t("dept.all")}</option>
                  {groups.map((group) => <option key={group.key} value={group.key}>{group.name}</option>)}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-500" />
              </div>
            )}
            <button type="button" className={btn("secondary", "sm")} onClick={() => window.print()}>
              <Printer className="size-4" /> {t("cat.printDay")}
            </button>
          </div>
        )}
      </div>

      <h3 className="mb-2 hidden font-semibold first-letter:uppercase print:block">{formatDate(day, lang)}</h3>

      {closed[day] ? (
        <Card className="p-5 text-sm text-slate-500">{t("order.closedDay")}</Card>
      ) : (
        <div className="space-y-5">
          {shownGroups.length === 0 && <Card className="p-5 text-sm text-slate-500">{t("cat.nobody")}</Card>}
          {shownGroups.map((group) => (
            <section key={group.key}>
              <h4 className="mb-2 font-semibold text-slate-900 print:break-after-avoid">
                {group.name} <span className="ml-1 font-normal text-slate-500">· {lunchCount(group.total)}</span>
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-2">
                {group.items.map((item) => {
                  const o = options.find((option) => option.key === item.key)!;
                  return (
                    <Card key={o.key} className="overflow-hidden print:break-inside-avoid">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                          <OptionDot option={o.key} opt={o} />
                          <span className="truncate">{optionName(o, o.key, lang, t)}</span>
                          {o.kind === "extra" && (
                            <span className="rounded bg-slate-100 px-1.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">extra</span>
                          )}
                        </span>
                        <span className="text-2xl font-bold tabular-nums text-slate-900">{item.count}</span>
                      </div>
                      {item.variants.length > 0 && (
                        <ul className="px-4 py-2 text-sm text-slate-600">
                          {item.variants.map(({ key, count }) => (
                            <li key={key}>{variantName(o.variants?.find((v) => v.key === key), lang)} · {count}</li>
                          ))}
                        </ul>
                      )}
                      {item.notes.length > 0 && (
                        <ul aria-label={t("diet.title")} className="space-y-1 border-t border-slate-100 px-4 py-2 text-sm text-amber-800">
                          {item.notes.map(({ text, count }) => (
                            <li key={text} className="flex items-start gap-1.5 [overflow-wrap:anywhere]">
                              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                              <span>{count} × {text}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
