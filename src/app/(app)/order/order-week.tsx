"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, CircleAlert, CloudOff, History, Info, Lock, Repeat, UserX, X } from "lucide-react";
import type { Choice } from "@/lib/db/schema";
import type { DayMenu, OrderCell } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { ABSENT, indexOptions, isBuiltin, optionName, optionStyle, variantName, type WeekOption } from "@/lib/meals";
import { pick, type DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { repeatLastWeek, saveMyChoices, saveMyExtra } from "@/app/actions/orders";
import { hasPending, isOffline, loadPending, queueChoices, queueExtra, storePending } from "@/lib/offline-queue";
import { MealVisual, OptionDot } from "@/components/meal-visual";
import { btn, Card } from "@/components/ui";

type Props = {
  week: string;
  userId: number;
  menu: DayMenu[];
  initial: Record<string, OrderCell>;
  open: boolean;
  options: WeekOption[];
  canRepeat: boolean;
  /** The week picker, shown at the top of the summary column on wide screens. */
  weekNav?: React.ReactNode;
};
type Toast = { kind: "ok" | "error"; text: string } | null;

export function OrderWeek({ week, userId, menu, initial, open, options, canRepeat, weekNav }: Props) {
  const { t, lang } = useT();
  const ox = indexOptions(options);
  const label = (k: string) => optionName(ox.byKey.get(k), k, lang, t);
  const [variants, setVariants] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(Object.entries(initial).map(([d, c]) => [d, c.variants ?? {}])),
  );
  const [extras, setExtras] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(Object.entries(initial).map(([d, c]) => [d, c.extras ?? []])),
  );
  const [choices, setChoices] = useState<Record<string, Choice | undefined>>(() =>
    Object.fromEntries(Object.entries(initial).map(([d, c]) => [d, c.choice])),
  );
  const openDays = menu.filter((d) => !d.closed);
  const firstEmpty = menu.findIndex((d) => !d.closed && !choices[d.date]);
  const [active, setActive] = useState(firstEmpty >= 0 ? firstEmpty : Math.max(0, menu.findIndex((d) => !d.closed)));
  const [toast, setToast] = useState<Toast>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [, startSave] = useTransition();
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => {
    clearTimeout(toastTimer.current);
    clearTimeout(advanceTimer.current);
  }, []);


  const flash = (tt: Toast) => {
    setToast(tt);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), tt?.kind === "error" ? 4000 : 1600);
  };

  // Offline: choices are kept on this device and sent when the connection is back.
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(false);
  const flushing = useRef(false);

  useEffect(() => {
    // Show what was chosen offline (the page itself may be an older copy from the cache).
    const restore = () => {
      const p = loadPending(userId, week);
      if (hasPending(p)) {
        setChoices((c) => {
          const n = { ...c };
          for (const [d, v] of Object.entries(p.choices)) n[d] = v ?? undefined;
          return n;
        });
        setExtras((x) => {
          const n = { ...x };
          for (const [d, v] of Object.entries(p.choices)) if (v === null || v === ABSENT) n[d] = [];
          for (const [k, on] of Object.entries(p.extras)) {
            const [d, key] = k.split("|");
            const list = (n[d] ?? []).filter((y) => y !== key);
            n[d] = on ? [...list, key] : list;
          }
          return n;
        });
        setVariants((vs) => {
          const n = { ...vs };
          for (const [k, on] of Object.entries(p.extras)) {
            const [d, key] = k.split("|");
            if (typeof on === "string") n[d] = { ...n[d], [key]: on };
          }
          return n;
        });
        setQueued(true);
      }
    };

    async function flush() {
      if (flushing.current || isOffline()) return;
      const p = loadPending(userId, week);
      if (!hasPending(p)) return setQueued(false);
      flushing.current = true;
      try {
        const entries = Object.entries(p.choices).map(([date, choice]) => ({ date, choice }));
        if (entries.length) {
          const res = await saveMyChoices(entries);
          if (!res.ok) throw new Error(res.error);
          p.choices = {};
          storePending(userId, week, p);
        }
        for (const [k, on] of Object.entries(p.extras)) {
          const [date, key] = k.split("|");
          const res = await saveMyExtra(date, key, on !== false, typeof on === "string" ? on : null);
          // An extra that can't be saved (e.g. no lunch that day) is dropped, not retried forever.
          if (!res.ok && res.error === "closed") throw new Error("closed");
          delete p.extras[k];
          storePending(userId, week, p);
        }
        setQueued(false);
        flash({ kind: "ok", text: t("offline.sent") });
      } catch (err) {
        if (isOffline()) return; // still offline — try again later
        // The server refused (deadline passed or invalid): drop the queue and show the real state.
        storePending(userId, week, { choices: {}, extras: {} });
        setQueued(false);
        flash({ kind: "error", text: err instanceof Error && err.message === "closed" ? t("order.deadlineClosed") : t("offline.notSent") });
        setTimeout(() => location.reload(), 1500);
      } finally {
        flushing.current = false;
      }
    }

    const update = () => {
      setOffline(isOffline());
      flush();
    };
    queueMicrotask(() => {
      restore();
      update();
    });
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, week]);

  function save(entries: { date: string; choice: Choice | null }[]) {
    const before = choices;
    const next = { ...choices };
    for (const e of entries) next[e.date] = e.choice ?? undefined;
    setChoices(next);
    const extrasBefore = extras;
    const cleared = entries.filter((e) => e.choice === null || e.choice === ABSENT).map((e) => e.date);
    if (cleared.length) setExtras((x) => ({ ...x, ...Object.fromEntries(cleared.map((d) => [d, []])) }));
    const keepOffline = () => {
      queueChoices(userId, week, entries);
      setQueued(true);
      flash({ kind: "ok", text: t("offline.savedLocally") });
    };
    if (isOffline()) {
      keepOffline();
      return next;
    }
    startSave(async () => {
      let res: Awaited<ReturnType<typeof saveMyChoices>>;
      try {
        res = await saveMyChoices(entries);
      } catch {
        if (isOffline()) return keepOffline();
        res = { ok: false, error: "invalid" };
      }
      if (res.ok) flash({ kind: "ok", text: t("order.saved") });
      else {
        setChoices(before);
        setExtras(extrasBefore);
        flash({ kind: "error", text: res.error === "closed" ? t("order.deadlineClosed") : t("order.saveError") });
      }
    });
    return next;
  }

  /** Ticks/unticks an extra, or (with `variant`) picks its type, e.g. bread → "white". */
  function toggleExtra(date: string, key: string, on: boolean, variant?: string) {
    if (!open) return;
    const before = extras;
    const variantsBefore = variants;
    const types = ox.byKey.get(key)?.variants ?? [];
    const v = on && types.length ? (variant ?? variants[date]?.[key] ?? types[0].key) : undefined;
    setExtras((x) => ({ ...x, [date]: on ? [...(x[date] ?? []).filter((k) => k !== key), key] : (x[date] ?? []).filter((k) => k !== key) }));
    if (v) setVariants((vs) => ({ ...vs, [date]: { ...vs[date], [key]: v } }));
    const keepOffline = () => {
      queueExtra(userId, week, date, key, on, v);
      setQueued(true);
      flash({ kind: "ok", text: t("offline.savedLocally") });
    };
    if (isOffline()) return keepOffline();
    startSave(async () => {
      let res: Awaited<ReturnType<typeof saveMyExtra>>;
      try {
        res = await saveMyExtra(date, key, on, v);
      } catch {
        if (isOffline()) return keepOffline();
        res = { ok: false, error: "invalid" };
      }
      if (res.ok) flash({ kind: "ok", text: t("order.saved") });
      else {
        setExtras(before);
        setVariants(variantsBefore);
        flash({
          kind: "error",
          text: res.error === "closed" ? t("order.deadlineClosed") : res.error === "needsLunch" ? t("order.extrasNeedLunch") : t("order.saveError"),
        });
      }
    });
  }

  function repeat() {
    if (!open || isOffline()) return;
    startSave(async () => {
      const res = await repeatLastWeek(week).catch(() => ({ ok: false as const, error: "invalid" as const }));
      if (!res.ok) {
        flash({ kind: "error", text: res.error === "closed" ? t("order.deadlineClosed") : res.error === "empty" ? t("order.repeatNothing") : t("order.saveError") });
        return;
      }
      setChoices((c) => ({ ...c, ...res.choices }));
      setExtras((x) => ({ ...x, ...res.extras }));
      setVariants((vs) => ({ ...vs, ...res.variants }));
      flash({
        kind: "ok",
        text: res.skipped ? t("order.repeatedSkipped", { n: res.copied, m: res.skipped }) : t("order.repeated", { n: res.copied }),
      });
    });
  }

  function choose(dayIdx: number, choice: Choice) {
    if (!open) return;
    const day = menu[dayIdx];
    const wasEmpty = !choices[day.date];
    const next = save([{ date: day.date, choice }]);
    if (wasEmpty && (ox.extras.length === 0 || choice === ABSENT)) {
      const nextIdx = menu.findIndex((d, i) => i > dayIdx && !d.closed && !next[d.date]);
      if (nextIdx >= 0) {
        clearTimeout(advanceTimer.current);
        advanceTimer.current = setTimeout(() => {
          setActive(nextIdx);
          document.getElementById("day-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }, 380);
      }
    }
  }

  const filled = openDays.filter((d) => choices[d.date]).length;
  const day = menu[active];
  const current = choices[day.date];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-y-3">
      {/* Wide screens: the day's title and the week picker share the top row, so the meal cards
          and the summary below them start at the same height. */}
      <div className="hidden items-end justify-between gap-2 lg:col-start-1 lg:row-start-1 lg:flex">
        <h2 className="text-lg font-bold text-slate-900 first-letter:uppercase">{formatDate(day.date, lang)}</h2>
        {open && current && !day.closed && (
          <button type="button" className="text-sm font-medium text-slate-500 hover:text-slate-800" onClick={() => save([{ date: day.date, choice: null }])}>
            {t("order.clearDay")}
          </button>
        )}
      </div>
      {weekNav && <div className="hidden lg:col-start-2 lg:row-start-1 lg:block">{weekNav}</div>}

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        {(offline || queued) && (
          <div className="mb-3 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
            <CloudOff className="mt-0.5 size-4 shrink-0" />
            <span>{offline ? t("offline.banner") : t("offline.sending")}</span>
          </div>
        )}
        {/* Day tabs */}
        {/* Day tabs on phones and tablets; on wide screens the summary on the right is the day picker. */}
        <div className="sticky top-16 z-20 -mx-4 bg-surface/95 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0 lg:hidden">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {menu.map((d, i) => {
              const c = choices[d.date];
              const isActive = i === active;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setActive(i)}
                  aria-current={isActive ? "date" : undefined}
                  className={`relative flex flex-col items-center rounded-xl px-1 py-2 transition-all ${
                    isActive
                      ? "bg-brand text-white shadow-md shadow-brand/20"
                      : "bg-card text-slate-700 ring-1 ring-slate-200 hover:ring-brand-300"
                  }`}
                >
                  <span className={`text-[11px] font-semibold uppercase tracking-wide ${isActive ? "text-brand-100" : "text-slate-400"}`}>
                    {formatDate(d.date, lang, { weekday: "short" }).replace(".", "")}
                  </span>
                  <span className="text-lg leading-tight font-bold">{formatDate(d.date, lang, { day: "numeric" })}</span>
                  <span className="mt-1 flex h-4 items-center">
                    {d.closed ? (
                      <span className={`text-[10px] ${isActive ? "text-brand-100" : "text-slate-400"}`}>—</span>
                    ) : c ? (
                      <span className={`flex size-4 items-center justify-center rounded-full ${isActive ? "bg-card" : optionStyle(ox.byKey.get(c), c).dot}`}>
                        <Check className={`size-3 ${isActive ? "text-brand" : "text-white"}`} strokeWidth={3} />
                      </span>
                    ) : (
                      <span className={`size-2 rounded-full ${isActive ? "bg-brand-300" : "bg-slate-200"}`} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Day panel */}
        <section id="day-panel" className="mt-3 scroll-mt-40 lg:mt-0" aria-live="polite">
          <div className="mb-3 flex items-baseline justify-between gap-2 lg:hidden">
            <h2 className="text-lg font-bold text-slate-900 first-letter:uppercase">{formatDate(day.date, lang)}</h2>
            {open && current && !day.closed && (
              <button type="button" className="text-sm font-medium text-slate-500 hover:text-slate-800" onClick={() => save([{ date: day.date, choice: null }])}>
                {t("order.clearDay")}
              </button>
            )}
          </div>

          {day.closed ? (
            <Card className="flex items-center gap-3 p-5 text-slate-600">
              <Info className="size-5 text-slate-400" />
              <span>
                {t("order.closedDay")}
                {day.closed !== "—" && <> · {day.closed}</>}
              </span>
            </Card>
          ) : (
            <>
              {!open && (
                <div className="mb-3 flex items-start gap-2.5 rounded-xl bg-slate-100 px-3.5 py-3 text-sm text-slate-600">
                  <Lock className="mt-0.5 size-4 shrink-0" />
                  <span>{t("order.deadlineClosed")}. {t("order.lockedHint")}</span>
                </div>
              )}
              {open && Object.keys(day.meals).length === 0 && (
                <div className="mb-3 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>{t("order.menuPending")}</span>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {ox.mains.map(({ key: opt }) => {
                  const meal = day.meals[opt];
                  const selected = current === opt;
                  const note = meal ? pick(lang, meal.noteRo, meal.noteRu) : "";
                  return (
                    <div
                      key={opt}
                      role="radio"
                      aria-checked={selected}
                      aria-disabled={!open}
                      tabIndex={open ? 0 : -1}
                      onClick={() => choose(active, opt)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          choose(active, opt);
                        }
                      }}
                      className={`group relative flex overflow-hidden rounded-2xl bg-card text-left transition-all sm:flex-col ${
                        selected
                          ? "ring-2 ring-brand shadow-lg shadow-brand/10"
                          : `ring-1 ring-slate-200 ${open ? "cursor-pointer hover:ring-brand-300 hover:shadow-md" : "opacity-60"}`
                      }`}
                    >
                      <div className="relative w-28 shrink-0 sm:w-full">
                        <MealVisual option={opt} opt={ox.byKey.get(opt)} imageId={meal?.imageId} className="h-full min-h-28 w-full sm:h-36" />
                        {meal?.imageId && (
                          <button
                            type="button"
                            className="absolute inset-0"
                            aria-label="Zoom"
                            onClick={(e) => {
                              e.stopPropagation();
                              setZoom(meal.imageId);
                            }}
                          />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
                        <div className="flex items-center gap-2 pr-7">
                          <OptionDot option={opt} opt={ox.byKey.get(opt)} />
                          <h3 className="font-semibold text-slate-900">{label(opt)}</h3>
                        </div>
                        {meal && meal.dishes.length > 0 ? (
                          <ul className="mt-2 space-y-1 text-sm text-slate-700">
                            {meal.dishes.map((d, i) => (
                              <li key={i} className="flex gap-2">
                                <span className="mt-2 size-1 shrink-0 rounded-full bg-slate-300" />
                                <span>{pick(lang, d.ro, d.ru)}</span>
                              </li>
                            ))}
                          </ul>
                        ) : isBuiltin(opt) ? (
                          <p className="mt-1.5 text-sm text-slate-500">{t(`optDesc.${opt}` as DictKey)}</p>
                        ) : null}
                        {note && <p className="mt-2 text-xs text-slate-500">{note}</p>}
                      </div>
                      <span
                        className={`absolute top-3 right-3 flex size-6 items-center justify-center rounded-full transition-all ${
                          selected ? "bg-brand text-white" : "bg-card/90 ring-1 ring-slate-300"
                        }`}
                      >
                        {selected && <Check className="size-4" strokeWidth={3} />}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Absent */}
              <button
                type="button"
                disabled={!open}
                onClick={() => choose(active, "absent")}
                aria-pressed={current === "absent"}
                className={`mt-3 flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left transition-all ${
                  current === "absent" ? "ring-2 ring-slate-500" : `ring-1 ring-slate-200 ${open ? "hover:ring-slate-400" : "opacity-60"}`
                }`}
              >
                <span className={`flex size-10 items-center justify-center rounded-full ${current === "absent" ? "bg-slate-600 text-slate-50" : "bg-slate-100 text-slate-500"}`}>
                  <UserX className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-900">{t("opt.absent")}</span>
                  <span className="block text-sm text-slate-500">{t("optDesc.absent")}</span>
                </span>
                {current === "absent" && <Check className="size-5 text-slate-700" strokeWidth={3} />}
              </button>

              {ox.extras.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">{t("order.extras")}</h3>
                  {(!current || current === ABSENT) && <p className="mb-2 text-xs text-slate-500">{t("order.extrasNeedLunch")}</p>}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {ox.extras.map((o) => {
                      const meal = day.meals[o.key];
                      const on = (extras[day.date] ?? []).includes(o.key);
                      const can = open && !!current && current !== ABSENT;
                      const types = o.variants ?? [];
                      const picked = variants[day.date]?.[o.key] ?? types[0]?.key;
                      return (
                        <div
                          key={o.key}
                          className={`overflow-hidden rounded-2xl bg-card transition-all ${
                            on ? "ring-2 ring-brand" : `ring-1 ring-slate-200 ${can ? "hover:ring-brand-300" : "opacity-60"}`
                          }`}
                        >
                          <label className={`relative flex ${can ? "cursor-pointer" : ""}`}>
                            <MealVisual option={o.key} opt={o} imageId={meal?.imageId} className="h-auto min-h-20 w-24 shrink-0" />
                            <span className="min-w-0 flex-1 p-3.5">
                              <span className="flex items-center gap-2 pr-7 font-semibold text-slate-900">
                                <OptionDot option={o.key} opt={o} /> {label(o.key)}
                              </span>
                              {meal && meal.dishes.length > 0 && (
                                <span className="mt-1 block text-sm text-slate-600">{meal.dishes.map((d) => pick(lang, d.ro, d.ru)).join(", ")}</span>
                              )}
                              {!on && types.length > 0 && (
                                <span className="mt-1 block text-xs text-slate-500">{types.map((v) => variantName(v, lang)).join(" · ")}</span>
                              )}
                            </span>
                            <input
                              type="checkbox"
                              className="absolute top-3 right-3 size-5 accent-brand"
                              checked={on}
                              disabled={!can}
                              onChange={(e) => toggleExtra(day.date, o.key, e.target.checked)}
                            />
                          </label>
                          {/* Extras with types (bread): pick one once ticked. */}
                          {on && types.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3.5 py-2.5" role="radiogroup" aria-label={label(o.key)}>
                              {types.map((v) => {
                                const sel = picked === v.key;
                                return (
                                  <button
                                    key={v.key}
                                    type="button"
                                    role="radio"
                                    aria-checked={sel}
                                    disabled={!open}
                                    onClick={() => !sel && toggleExtra(day.date, o.key, true, v.key)}
                                    className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
                                      sel ? "bg-brand text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                    }`}
                                  >
                                    {variantName(v, lang)}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {initial[day.date]?.byOther && initial[day.date]?.choice === current && (
                <p className="mt-2 text-xs text-slate-500">{t("order.changedByAccounting")}</p>
              )}
            </>
          )}
        </section>
      </div>

      {/* Summary */}
      <aside className="space-y-3 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-2 lg:self-start">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">{t("order.summary")}</h2>
            <span className="text-sm text-slate-500">{t("order.progress", { n: filled, total: openDays.length })}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${openDays.length ? (filled / openDays.length) * 100 : 0}%` }} />
          </div>
          {/* Wide screens only: the days, also used to switch day (phones use the tabs at the top instead). */}
          <ul className="-mx-1.5 mt-3 hidden space-y-1 lg:block">
            {menu.map((d, i) => {
              const c = choices[d.date];
              const isActive = i === active;
              return (
                <li key={d.date}>
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-current={isActive ? "date" : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors ${
                      isActive ? "bg-brand-50 ring-1 ring-brand ring-inset" : "hover:bg-slate-50"
                    }`}
                  >
                    <span className={`w-20 shrink-0 first-letter:uppercase ${isActive ? "font-semibold text-brand-800" : "text-slate-500"}`}>{formatDate(d.date, lang, { weekday: "short", day: "numeric" })}</span>
                    {d.closed ? (
                      <span className="text-slate-400">{t("order.closedDay")}</span>
                    ) : c ? (
                      <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800">
                        <OptionDot option={c} opt={ox.byKey.get(c)} />
                        <span className="truncate">
                          {label(c)}
                          {(extras[d.date] ?? [])
                            .map((x) => {
                              const v = ox.byKey.get(x)?.variants?.find((y) => y.key === variants[d.date]?.[x]);
                              return ` + ${label(x)}${v ? ` (${variantName(v, lang).toLowerCase()})` : ""}`;
                            })
                            .join("")}
                        </span>
                      </span>
                    ) : (
                      <span className="text-amber-600">{t("notFilled")}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {open && (
            <div className="mt-4 space-y-2 lg:mt-3 lg:border-t lg:border-slate-100 lg:pt-3">
              <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">{t("order.allWeek")}</p>
              {canRepeat && (
                <button type="button" className={btn("secondary", "sm", "w-full justify-start")} disabled={offline} onClick={repeat}>
                  <History className="size-4" /> {t("order.repeatLastWeek")}
                </button>
              )}
              <button
                type="button"
                className={btn("secondary", "sm", "w-full justify-start")}
                disabled={!current || !!day.closed}
                onClick={() => current && save(openDays.map((d) => ({ date: d.date, choice: current })))}
              >
                <Repeat className="size-4" /> {t("order.sameAllWeek")}
              </button>
              <button
                type="button"
                className={btn("secondary", "sm", "w-full justify-start")}
                onClick={() => save(openDays.map((d) => ({ date: d.date, choice: "absent" as const })))}
              >
                <UserX className="size-4" /> {t("order.absentAllWeek")}
              </button>
            </div>
          )}
        </Card>
        <p className="flex gap-2 px-1 text-xs text-slate-500">
          <Info className="size-4 shrink-0" />
          {t("order.notFilledNote")}
        </p>
      </aside>

      {/* Toast */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center lg:bottom-8">
        {toast && (
          <div
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-lg ${toast.kind === "ok" ? "bg-slate-900 text-slate-50" : "bg-red-600 text-white"}`}
          >
            {toast.kind === "ok" ? <Check className="size-4" /> : <CircleAlert className="size-4" />}
            {toast.text}
          </div>
        )}
      </div>

      {zoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/images/${zoom}`} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
          <button className="absolute top-4 right-4 flex size-10 items-center justify-center rounded-full bg-card/90" aria-label={t("close")}>
            <X className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
