"use client";
import { useState } from "react";
import { Printer, TriangleAlert } from "lucide-react";
import type { WeekSummary } from "@/lib/reports";
import { formatDate, todayLocal } from "@/lib/dates";
import { optionName, variantName } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { OptionDot } from "./meal-visual";
import { btn, Card } from "./ui";

type Props = Pick<WeekSummary, "days" | "closed" | "options" | "counts" | "guests"> & {
  rows: { id: number; name: string; dietNote?: string | null; cells: WeekSummary["rows"][number]["cells"] }[];
};

/** Who eats what, one day at a time: a column per option, one name per line. */
export function DayNames({ days, closed, options, counts, guests, rows }: Props) {
  const { t, lang } = useT();
  const openDays = days.filter((d) => !closed[d]);
  const today = todayLocal();
  const [day, setDay] = useState(() => openDays.find((d) => d >= today) ?? openDays[0] ?? days[0]);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const mains = options.filter((o) => o.kind === "main");
  const extras = options.filter((o) => o.kind === "extra");
  const dayTotal = (d: string) => mains.reduce((a, o) => a + counts[d][o.key], 0);
  const person = (p: Props["rows"][number]) => (
    <li key={p.id}>
      {p.dietNote ? (
        <>
          <button
            type="button"
            className="inline-flex items-center gap-1 text-left font-medium text-amber-700 hover:underline print:no-underline"
            aria-expanded={noteFor === p.id}
            onClick={() => setNoteFor(noteFor === p.id ? null : p.id)}
          >
            {p.name} <TriangleAlert className="size-3.5 shrink-0" />
          </button>
          <span className={`mb-1 block rounded-lg bg-amber-50 px-2 py-0.5 text-xs leading-5 text-amber-800 ${noteFor === p.id ? "" : "hidden print:block"}`}>
            {p.dietNote}
          </span>
        </>
      ) : (
        <span className="text-slate-700">{p.name}</span>
      )}
    </li>
  );
  // Main options always get a column; extras only when somebody took one that day.
  const columns = [...mains, ...extras.filter((o) => counts[day]?.[o.key] > 0)];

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
                  setNoteFor(null);
                }}
                className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-brand text-white" : "bg-card text-slate-600 ring-1 ring-slate-200 ring-inset hover:ring-brand-300"
                }`}
              >
                <span className="first-letter:uppercase">{formatDate(d, lang, { weekday: "short", day: "numeric" }).replace(".", "")}</span>
                <span className={`ml-1.5 tabular-nums ${active ? "text-brand-100" : "text-slate-400"}`}>{closed[d] ? "—" : dayTotal(d)}</span>
              </button>
            );
          })}
        </div>
        {!closed[day] && (
          <button type="button" className={btn("secondary", "sm")} onClick={() => window.print()}>
            <Printer className="size-4" /> {t("cat.printDay")}
          </button>
        )}
      </div>

      <h3 className="mb-2 text-base font-semibold text-slate-900 first-letter:uppercase">
        {formatDate(day, lang)}
        {!closed[day] && <span className="ml-2 font-normal text-slate-500">· {t("cat.dayMeals", { n: dayTotal(day) })}</span>}
      </h3>

      {closed[day] ? (
        <Card className="p-5 text-sm text-slate-500">{t("order.closedDay")}</Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4">
          {columns.map((o) => {
            const people = rows.filter((r) => r.cells[day]?.choice === o.key || (r.cells[day]?.extras ?? []).includes(o.key));
            const dayGuests = guests.filter((g) => g.date === day && g.choice === o.key);
            const n = counts[day][o.key];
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
                  <span className="text-2xl font-bold tabular-nums text-slate-900">{n}</span>
                </div>
                {n === 0 ? (
                  <p className="px-4 py-3 text-sm text-slate-400">{t("cat.nobody")}</p>
                ) : (
                  <ul className="px-4 py-2 text-sm leading-7">
                    {o.variants?.length
                      ? // Extras with types (bread): the names under each type.
                        [...o.variants, { key: "", nameRo: "—", nameRu: "—", nameEn: "—" }].map((v) => {
                          const group = people.filter((p) => (p.cells[day]?.variants?.[o.key] ?? "") === v.key || (v.key === "" && !o.variants!.some((x) => x.key === p.cells[day]?.variants?.[o.key])));
                          if (!group.length) return null;
                          return (
                            <li key={v.key || "none"} className="mt-1 first:mt-0">
                              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                {variantName(v, lang)} <span className="text-slate-400">· {group.length}</span>
                              </p>
                              <ul>{group.map(person)}</ul>
                            </li>
                          );
                        })
                      : people.map(person)}
                    {dayGuests.map((g) => (
                      <li key={`g${g.id}`} className="text-slate-600 italic">
                        {t("guest.prefix")}: {g.name}
                        {g.quantity > 1 && <span className="font-semibold not-italic"> ×{g.quantity}</span>}
                        {g.note && <span className="block text-xs leading-5 text-amber-800 not-italic">{g.note}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
