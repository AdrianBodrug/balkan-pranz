"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, X, PencilLine, SlidersHorizontal, TriangleAlert } from "lucide-react";
import type { Choice } from "@/lib/db/schema";
import type { OrderCell } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { ABSENT, indexOptions, isOfferedOn, optionCode, optionName, optionStyle, variantName, type WeekOption } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { setChoiceForUser, setExtraForUser } from "@/app/actions/orders";
import { OptionDot } from "@/components/meal-visual";
import { Card, inputCls } from "@/components/ui";

/**
 * Allergies / diet note under a person's name. In lists it wraps onto at most two lines (full text
 * on hover); `full` shows all of it (the edit popup).
 */
function DietNote({ note, full = false }: { note: string; full?: boolean }) {
  return (
    <span
      title={full ? undefined : note}
      className={`mt-0.5 inline-flex items-start gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-800 ring-1 ring-amber-200 ring-inset ${
        full ? "w-full justify-center px-3 py-2.5 text-center text-sm" : "max-w-64 text-[11px] leading-4 font-medium"
      }`}
    >
      <TriangleAlert className={`shrink-0 text-amber-600 ${full ? "mt-0.5 size-4" : "mt-px size-3"}`} />
      <span className={`whitespace-normal ${full ? "" : "line-clamp-2 break-words"}`}>{note}</span>
    </span>
  );
}

type Row = { id: number; name: string; department: string | null; dietNote?: string | null; cells: Record<string, OrderCell | undefined> };
type Status = "all" | "complete" | "partial" | "none" | "absent";

export function AdminWeek({
  days,
  closed,
  rows: initialRows,
  options,
  guestMeals = 0,
  counts,
  children,
}: {
  guestMeals?: number;
  /** date → option key → how many (guests included); used by the phone day view. */
  counts?: Record<string, Record<string, number>>;
  days: string[];
  closed: Record<string, string | null>;
  options: WeekOption[];
  rows: Row[];
  children: React.ReactNode;
}) {
  const { t, lang } = useT();
  const ox = indexOptions(options);
  const label = (k: string) => optionName(ox.byKey.get(k), k, lang, t);
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [q, setQ] = useState("");
  const [opt, setOpt] = useState<Choice | "">("");
  const [day, setDay] = useState("");
  const [status, setStatus] = useState<Status>("all");
  // Phones: one day at a time, filters folded away.
  const [mDay, setMDay] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    const open = days.filter((d) => !closed[d]);
    return open.find((d) => d >= today) ?? open[0] ?? days[0];
  });
  const [showFilters, setShowFilters] = useState(false);
  const [editKey, setEdit] = useState<{ id: number; date: string } | null>(null);
  const edit = editKey ? { row: rows.find((r) => r.id === editKey.id)!, date: editKey.date } : null;
  const editExtras = edit ? ox.extras.filter((o) => isOfferedOn(o, edit.date)) : [];
  const [, start] = useTransition();
  const openDays = days.filter((d) => !closed[d]);

  const info = (r: Row, scope = openDays) => {
    const filled = scope.filter((d) => r.cells[d]).length;
    return { filled, total: scope.length, absent: scope.some((d) => r.cells[d]?.choice === "absent") };
  };

  const stats = useMemo(() => {
    let submitted = 0, meals = 0, absences = 0;
    for (const r of rows) {
      const i = info(r);
      if (i.filled > 0) submitted++;
      for (const d of openDays) {
        const c = r.cells[d]?.choice;
        if (c === "absent") absences++;
        else if (c) meals++;
      }
    }
    return { total: rows.length, submitted, missing: rows.length - submitted, meals, absences };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return rows.filter((r) => {
      if (needle && !r.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(needle)) return false;
      if (opt) {
        const ds = day ? [day] : openDays;
        if (!ds.some((d) => r.cells[d]?.choice === opt || (r.cells[d]?.extras ?? []).includes(opt))) return false;
      }
      // With a day selected, the status filter looks at that day only.
      const i = info(r, day ? [day] : openDays);
      if (status === "complete" && i.filled !== i.total) return false;
      if (status === "partial" && (i.filled === 0 || i.filled === i.total)) return false;
      if (status === "none" && i.filled !== 0) return false;
      if (status === "absent" && !i.absent) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, opt, day, status]);

  function apply(row: Row, date: string, choice: Choice | null) {
    const before = rows;
    const keepExtras = choice && choice !== ABSENT ? (row.cells[date]?.extras ?? []) : [];
    setRows(rows.map((r) => (r.id === row.id ? { ...r, cells: { ...r.cells, [date]: choice ? { choice, byOther: true, extras: keepExtras } : undefined } } : r)));
    if (!editExtras.length || !choice || choice === ABSENT) setEdit(null);
    start(async () => {
      const res = await setChoiceForUser(row.id, [{ date, choice }]);
      if (!res.ok) setRows(before);
      else router.refresh();
    });
  }

  function toggleExtra(row: Row, date: string, key: string, on: boolean, variant?: string) {
    const before = rows;
    const cell = row.cells[date];
    if (!cell) return;
    const types = ox.byKey.get(key)?.variants ?? [];
    const v = on && types.length ? (variant ?? cell.variants?.[key] ?? types[0].key) : undefined;
    const extras = on ? [...(cell.extras ?? []).filter((x) => x !== key), key] : (cell.extras ?? []).filter((x) => x !== key);
    const variants = v ? { ...cell.variants, [key]: v } : cell.variants;
    setRows(rows.map((r) => (r.id === row.id ? { ...r, cells: { ...r.cells, [date]: { ...cell, extras, variants } } } : r)));
    start(async () => {
      const res = await setExtraForUser(row.id, date, key, on, v);
      if (!res.ok) setRows(before);
      else router.refresh();
    });
  }

  const statCard = (label: string, value: number, onClick?: () => void, tone = "text-slate-900") => (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="rounded-2xl bg-card p-4 text-left ring-1 ring-slate-200/80 transition enabled:hover:ring-brand-300"
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value}</div>
    </button>
  );

  const selectCls = `${inputCls} pr-8 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2364748b' stroke-width='2'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")] bg-[right_0.75rem_center] bg-no-repeat`;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {statCard(t("admin.submitted"), stats.submitted, () => setStatus("all"))}
        {statCard(t("admin.notSubmitted"), stats.missing, () => setStatus("none"), stats.missing ? "text-amber-600" : "text-slate-900")}
        {statCard(t("admin.mealsOrdered"), stats.meals + guestMeals)}
        {statCard(t("admin.absences"), stats.absences, () => setStatus("absent"))}
      </div>

      {children}

      <section>
        <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_180px_200px]">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
              <input className={`${inputCls} pl-10`} placeholder={t("admin.search")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
              className={`flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ring-1 ring-inset md:hidden ${
                showFilters || opt || status !== "all" ? "bg-brand-50 text-brand-700 ring-brand-200" : "bg-card text-slate-700 ring-slate-200"
              }`}
            >
              <SlidersHorizontal className="size-4" /> {t("admin.filters")}
            </button>
          </div>
          <select className={`${selectCls} ${showFilters ? "" : "max-md:hidden"}`} value={opt} onChange={(e) => setOpt(e.target.value as Choice | "")} aria-label={t("admin.filterOption")}>
            <option value="">{t("admin.allOptions")}</option>
            {[...ox.mains.map((o) => o.key), ABSENT, ...ox.extras.map((o) => o.key)].map((c) => (
              <option key={c} value={c}>{label(c)}{ox.byKey.get(c)?.kind === "extra" ? " (+)" : ""}</option>
            ))}
          </select>
          <select className={`${selectCls} max-md:hidden`} value={day} onChange={(e) => setDay(e.target.value)} aria-label={t("admin.filterDay")}>
            <option value="">{t("admin.allDays")}</option>
            {openDays.map((d) => (
              <option key={d} value={d}>{formatDate(d, lang, { weekday: "long", day: "numeric" })}</option>
            ))}
          </select>
          <select className={`${selectCls} ${showFilters ? "" : "max-md:hidden"}`} value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label={t("admin.filterStatus")}>
            <option value="all">{t("admin.statusAll")}</option>
            <option value="complete">{t("admin.statusComplete")}</option>
            <option value="partial">{t("admin.statusPartial")}</option>
            <option value="none">{t("admin.statusNone")}</option>
            <option value="absent">{t("admin.statusAbsent")}</option>
          </select>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{t("admin.showing", { n: filtered.length, total: rows.length })}</span>
          <span className="flex flex-wrap items-center gap-3 max-md:hidden">
            {[...ox.mains.map((o) => o.key), ABSENT].map((c) => (
              <span key={c} className="flex items-center gap-1">
                <span className={`flex h-5 min-w-5 items-center justify-center rounded px-0.5 text-[10px] font-bold ring-1 ring-inset ${optionStyle(ox.byKey.get(c), c).chip}`}>
                  {optionCode(ox.byKey.get(c), c, lang, t)}
                </span>
                {label(c)}
              </span>
            ))}
            {/* Extras show as coloured dots inside a day's box. */}
            {ox.extras.map((o) => (
              <span key={o.key} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${optionStyle(o, o.key).dot}`} />
                {label(o.key)}
              </span>
            ))}
          </span>
        </div>

        {/* Phones: one day at a time; tap a person to change their choice. */}
        <div className="md:hidden">
          <div className="mb-2 grid grid-cols-5 gap-1.5">
            {days.map((d) => {
              const on = d === mDay;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!!closed[d]}
                  onClick={() => setMDay(d)}
                  aria-pressed={on}
                  className={`flex flex-col items-center rounded-xl py-1.5 text-xs font-semibold uppercase ${
                    on ? "bg-brand text-white" : closed[d] ? "bg-card text-slate-300 ring-1 ring-slate-100" : "bg-card text-slate-600 ring-1 ring-slate-200"
                  }`}
                >
                  {formatDate(d, lang, { weekday: "short" }).replace(".", "")}
                  <span className="text-base leading-tight font-bold normal-case">{formatDate(d, lang, { day: "numeric" })}</span>
                </button>
              );
            })}
          </div>
          {counts?.[mDay] && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {ox.mains.filter((o) => isOfferedOn(o, mDay)).map((o) => (
                <span key={o.key} className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-inset ${optionStyle(o, o.key).chip}`}>
                  {label(o.key)} <span className="tabular-nums">{counts[mDay][o.key] ?? 0}</span>
                </span>
              ))}
              <span className="flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-xs font-semibold text-white">
                {t("admin.total")} <span className="tabular-nums">{ox.mains.reduce((a, o) => a + (counts[mDay][o.key] ?? 0), 0)}</span>
              </span>
            </div>
          )}
          <Card className="divide-y divide-slate-100 overflow-hidden">
            {filtered.map((r) => {
              const c = r.cells[mDay];
              return (
                <button key={r.id} type="button" onClick={() => setEdit({ id: r.id, date: mDay })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{r.name}</span>
                    {r.dietNote && <DietNote note={r.dietNote} />}
                  </span>
                  {c ? (
                    <span className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-inset ${optionStyle(ox.byKey.get(c.choice), c.choice).chip}`}>
                      {c.choice === ABSENT ? t("optShort.absent") : label(c.choice)}
                      {c.extras?.length ? (
                        <span className="flex items-center gap-0.5">
                          {c.extras.map((x) => (
                            <span key={x} className={`size-2 rounded-full ring-1 ring-white ${optionStyle(ox.byKey.get(x), x).dot}`} />
                          ))}
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs font-medium text-amber-600">{t("notFilled")}</span>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-500">{t("admin.noResults")}</p>}
          </Card>
        </div>

        <Card className="overflow-hidden max-md:hidden">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  <th className="sticky left-0 z-10 border-b border-slate-200 bg-card px-4 py-3 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    {t("admin.name")}
                  </th>
                  {days.map((d) => (
                    <th
                      key={d}
                      className={`border-b border-slate-200 px-2 py-3 text-center text-xs font-semibold tracking-wide uppercase ${day === d ? "bg-brand-50 text-brand-700" : "text-slate-500"}`}
                    >
                      {formatDate(d, lang, { weekday: "short", day: "numeric" })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="group">
                    <td className="sticky left-0 z-[1] border-b border-slate-100 bg-card px-4 py-2 font-medium text-slate-800 group-hover:bg-slate-50">
                      <span className="block whitespace-nowrap">{r.name}</span>
                      {r.dietNote && <DietNote note={r.dietNote} />}
                    </td>
                    {days.map((d) => {
                      const c = r.cells[d];
                      return (
                        <td key={d} className={`border-b border-slate-100 px-1.5 py-1.5 text-center group-hover:bg-slate-50 ${day === d ? "bg-brand-50/40" : ""}`}>
                          {closed[d] ? (
                            <span className="text-slate-300">·</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEdit({ id: r.id, date: d })}
                              title={
                                c?.extras?.length
                                  ? `${label(c.choice)} + ${c.extras.map((x) => label(x)).join(" + ")}`
                                  : t("admin.editCell")
                              }
                              className={`inline-flex h-8 min-w-12 items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold ring-1 ring-inset transition hover:scale-105 ${
                                c ? optionStyle(ox.byKey.get(c.choice), c.choice).chip : "bg-card text-slate-300 ring-dashed ring-slate-200 hover:text-slate-500"
                              }`}
                            >
                              {c ? optionCode(ox.byKey.get(c.choice), c.choice, lang, t) : "?"}
                              {c?.extras?.length ? (
                                <span className="flex items-center gap-0.5">
                                  {c.extras.map((x) => (
                                    <span key={x} className={`size-2 rounded-full ring-1 ring-white ${optionStyle(ox.byKey.get(x), x).dot}`} />
                                  ))}
                                </span>
                              ) : null}
                              {c?.byOther && <PencilLine className="size-3 opacity-60" />}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={days.length + 1} className="px-4 py-10 text-center text-slate-500">
                      {t("admin.noResults")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 max-md:hidden">
          <PencilLine className="size-3.5" /> {t("admin.editHint")}
        </p>
      </section>

      {edit && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 sm:items-center" onClick={() => setEdit(null)}>
          <div role="dialog" aria-modal="true" className="pb-safe w-full max-w-sm rounded-t-2xl bg-card p-5 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{edit.row.name}</p>
                <p className="text-sm text-slate-500 first-letter:uppercase">{formatDate(edit.date, lang)}</p>
              </div>
              <button className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100" onClick={() => setEdit(null)} aria-label={t("close")}>
                <X className="size-5" />
              </button>
            </div>
            {edit.row.dietNote && (
              <div className="-mt-1 mb-4">
                <DietNote note={edit.row.dietNote} full />
              </div>
            )}
            <div className="space-y-1.5">
              {[...ox.mains.filter((o) => isOfferedOn(o, edit.date)).map((o) => o.key), ABSENT].map((c) => {
                const active = edit.row.cells[edit.date]?.choice === c;
                return (
                  <button
                    key={c}
                    onClick={() => apply(edit.row, edit.date, c)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium ring-1 ${active ? "bg-brand-50 text-brand-800 ring-brand-300" : "ring-slate-200 hover:bg-slate-50"}`}
                  >
                    <OptionDot option={c} opt={ox.byKey.get(c)} />
                    {c === ABSENT ? t("opt.absent") : label(c)}
                  </button>
                );
              })}
              {editExtras.length > 0 && (
                <div className="mt-3 border-t border-slate-200 pt-3">
                  <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">{t("order.extras")}</p>
                  {editExtras.map((o) => {
                    const cell = edit.row.cells[edit.date];
                    const can = !!cell && cell.choice !== ABSENT;
                    const on = !!cell?.extras?.includes(o.key);
                    const picked = cell?.variants?.[o.key] ?? o.variants?.[0]?.key;
                    return (
                      <div key={o.key}>
                        <label className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${can ? "cursor-pointer hover:bg-slate-50" : "opacity-50"}`}>
                          <input type="checkbox" className="size-4 accent-brand" checked={on} disabled={!can} onChange={(e) => toggleExtra(edit.row, edit.date, o.key, e.target.checked)} />
                          <OptionDot option={o.key} opt={o} /> {label(o.key)}
                        </label>
                        {on && (o.variants?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5 pb-1.5 pl-11">
                            {o.variants!.map((v) => (
                              <button
                                key={v.key}
                                type="button"
                                aria-pressed={picked === v.key}
                                onClick={() => picked !== v.key && toggleExtra(edit.row, edit.date, o.key, true, v.key)}
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${picked === v.key ? "bg-brand text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
                              >
                                {variantName(v, lang)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!edit.row.cells[edit.date] || edit.row.cells[edit.date]?.choice === ABSENT ? (
                    <p className="px-1 text-xs text-slate-500">{t("order.extrasNeedLunch")}</p>
                  ) : null}
                </div>
              )}
              {edit.row.cells[edit.date] && (
                <button onClick={() => apply(edit.row, edit.date, null)} className="w-full rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-50">
                  {t("order.clearDay")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
