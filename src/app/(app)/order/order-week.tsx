"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, CircleAlert, CloudOff, History, Info, Lock, Maximize, Repeat, UserX, X } from "lucide-react";
import type { Choice } from "@/lib/db/schema";
import type { DayMenu, OrderCell } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { ABSENT, indexOptions, isBuiltin, isOfferedOn, optionName, optionStyle, variantName, type WeekOption } from "@/lib/meals";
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
  /** The week picker for the phone top bar (above the day tabs). */
  weekNavTop?: React.ReactNode;
  /** Shown under the top bar (e.g. the reminders suggestion). */
  notice?: React.ReactNode;
};
type Toast = { kind: "ok" | "error"; text: string } | null;

export function OrderWeek({ week, userId, menu, initial, open, options, canRepeat, weekNav, weekNavTop, notice }: Props) {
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
  const [photo, setPhoto] = useState<{ id: string; name: string } | null>(null);
  const photoDialog = useRef<HTMLDialogElement>(null);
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
    if (wasEmpty && (!ox.extras.some((o) => isOfferedOn(o, day.date)) || choice === ABSENT)) {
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

  const day = menu[active];
  const current = choices[day.date];
  const dayMains = ox.mains.filter((o) => isOfferedOn(o, day.date));
  const dayExtras = ox.extras.filter((o) => isOfferedOn(o, day.date));
  const selectedOption = current ? ox.byKey.get(current) : undefined;
  const weekChoice = current === ABSENT || (selectedOption && openDays.every((d) => isOfferedOn(selectedOption, d.date)));

  return (
    // Two independent columns on wide screens: the day (left) and the week picker + summary (right).
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="min-w-0">
        {/* Phones and tablets: the top bar of this page is the week picker plus the day tabs (the app
            header is hidden here). On wide screens the summary on the right is the day picker. */}
        <div className="sticky top-0 z-20 -mx-4 -mt-5 border-b border-slate-200/80 bg-surface/95 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
          {weekNavTop && <div className="mb-2.5">{weekNavTop}</div>}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {menu.map((d, i) => {
              const c = choices[d.date];
              const isActive = i === active;
              const st = c && !d.closed ? optionStyle(ox.byKey.get(c), c) : null;
              const choiceName = c && st ? label(c) : "";
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setActive(i)}
                  aria-current={isActive ? "date" : undefined}
                  className={`relative flex flex-col items-center rounded-xl px-1 py-2 transition-all ${
                    isActive
                      ? // Selected day: the strong colour of its meal (or brand blue when nothing is chosen yet).
                        `${st ? `${st.solid} ${st.pale} text-(color:--meal-pale)` : "bg-brand text-white"} shadow-md shadow-black/10`
                      : st
                        ? // Tinted with the colour of the meal chosen that day (e.g. Dietă → turquoise).
                          `${st.chip} ring-1 ring-inset hover:ring-2`
                        : "bg-card text-slate-700 ring-1 ring-slate-200 hover:ring-brand-300"
                  }`}
                >
                  <span className={`text-[11px] font-semibold uppercase tracking-wide ${isActive ? (st ? "" : "text-white/80") : st ? "opacity-70" : "text-slate-400"}`}>
                    {formatDate(d.date, lang, { weekday: "short" }).replace(".", "")}
                  </span>
                  <span className="text-lg leading-tight font-bold">{formatDate(d.date, lang, { day: "numeric" })}</span>
                  <span className="mt-1 flex h-4 items-center">
                    {d.closed ? (
                      <span className={`text-[10px] ${isActive ? "text-white/80" : "text-slate-400"}`}>—</span>
                    ) : st && choiceName ? (
                      <span className={`flex h-4 min-w-4 items-center justify-center rounded px-0.5 text-xs leading-none font-bold ${isActive ? `bg-(--meal-pale) ${st.tick}` : st.badge}`}>
                        <span aria-hidden="true">{Array.from(choiceName.trim())[0]?.toLocaleUpperCase(lang)}</span>
                        <span className="sr-only">{choiceName}</span>
                      </span>
                    ) : (
                      <span className={`size-2 rounded-full ${isActive ? "bg-white/50" : "bg-slate-200"}`} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 lg:mt-0">
          {notice}
          {(offline || queued) && (
            <div className="mb-3 flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
              <CloudOff className="mt-0.5 size-4 shrink-0" />
              <span>{offline ? t("offline.banner") : t("offline.sending")}</span>
            </div>
          )}
        </div>

        {/* Day panel */}
        <section id="day-panel" className="scroll-mt-48 lg:scroll-mt-24" aria-live="polite">
          <div className="mb-2 flex items-baseline justify-between gap-2 sm:mb-3">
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
              <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
                {dayMains.map(({ key: opt }) => {
                  const meal = day.meals[opt];
                  const imageId = meal?.imageId;
                  const selected = current === opt;
                  const note = meal ? pick(lang, meal.noteRo, meal.noteRu, meal.noteEn) : "";
                  return (
                    <div key={opt} className="relative">
                      <div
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
                        className={`group relative flex h-full overflow-hidden rounded-xl text-left transition-all sm:flex-col sm:rounded-2xl ${
                          selected
                            ? // Same colours as the day tiles: the meal's light tint, outlined in its strong colour.
                              `${optionStyle(ox.byKey.get(opt), opt).chip} ring-2 ${optionStyle(ox.byKey.get(opt), opt).ring} shadow-lg shadow-black/5`
                            : `bg-card ring-1 ring-slate-200 ${open ? "cursor-pointer hover:ring-slate-300 hover:shadow-md" : "opacity-60"}`
                        }`}
                      >
                        <div className="relative min-h-20 w-20 shrink-0 min-[400px]:w-24 sm:min-h-0 sm:w-full">
                          <MealVisual option={opt} opt={ox.byKey.get(opt)} imageId={meal?.imageId} className="absolute inset-0 h-full w-full sm:static sm:h-36" />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col px-2.5 py-1.5 sm:p-4">
                          <div className="flex items-center gap-1.5 pr-6 sm:gap-2 sm:pr-7">
                            <OptionDot option={opt} opt={ox.byKey.get(opt)} />
                            <h3 className="font-semibold leading-5 text-slate-900 sm:leading-normal">{label(opt)}</h3>
                          </div>
                          {meal && meal.dishes.length > 0 ? (
                            <ul className="mt-1 text-sm leading-4 text-slate-700 sm:mt-2 sm:space-y-1 sm:leading-5">
                              {meal.dishes.map((d, i) => (
                                <li key={i} className="flex gap-1.5 sm:gap-2">
                                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-slate-300 sm:mt-2" />
                                  <span className="min-w-0 wrap-break-word">{pick(lang, d.ro, d.ru, d.en)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : isBuiltin(opt) ? (
                            <p className="mt-1.5 text-sm text-slate-500">{t(`optDesc.${opt}` as DictKey)}</p>
                          ) : null}
                          {note && <p className="mt-1 text-xs text-slate-500 sm:mt-2">{note}</p>}
                        </div>
                        <span
                          className={`absolute top-2 right-2 flex size-5 items-center justify-center rounded-full transition-all sm:top-3 sm:right-3 sm:size-6 ${
                            selected ? `${optionStyle(ox.byKey.get(opt), opt).solid} text-white` : "bg-card/90 ring-1 ring-slate-300"
                          }`}
                        >
                          {selected && <Check className="size-4" strokeWidth={3} />}
                        </span>
                      </div>
                      {imageId && (
                        <button
                          type="button"
                          className="absolute inset-y-0 left-0 flex w-20 cursor-zoom-in items-start p-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white min-[400px]:w-24 sm:bottom-auto sm:h-36 sm:w-full sm:p-2"
                          aria-label={t("order.enlargePhoto", { name: label(opt) })}
                          aria-haspopup="dialog"
                          onClick={() => {
                            setPhoto({ id: imageId, name: label(opt) });
                            photoDialog.current?.showModal();
                          }}
                        >
                          <span className="rounded-md bg-black/65 p-1 text-white">
                            <Maximize className="size-4" aria-hidden="true" />
                          </span>
                        </button>
                      )}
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
                className={`mt-2 flex w-full items-center gap-2.5 rounded-xl bg-card px-3 py-2 text-left transition-all sm:mt-3 sm:gap-3 sm:rounded-2xl sm:p-4 ${
                  current === "absent" ? "ring-2 ring-slate-500" : `ring-1 ring-slate-200 ${open ? "hover:ring-slate-400" : "opacity-60"}`
                }`}
              >
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-full sm:size-10 ${current === "absent" ? "bg-slate-600 text-slate-50" : "bg-slate-100 text-slate-500"}`}>
                  <UserX className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-5 text-slate-900 sm:leading-normal">{t("opt.absent")}</span>
                  <span className="block text-sm leading-4 text-slate-500 sm:leading-5">{t("optDesc.absent")}</span>
                </span>
                {current === "absent" && <Check className="size-5 text-slate-700" strokeWidth={3} />}
              </button>

              {dayExtras.length > 0 && (
                <div className="mt-5">
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">{t("order.extras")}</h3>
                  {(!current || current === ABSENT) && <p className="mb-2 text-xs text-slate-500">{t("order.extrasNeedLunch")}</p>}
                  {/* Small rounded tiles, three per row; more extras wrap onto the next row. */}
                  <div className="grid max-w-xs grid-cols-3 gap-x-3 gap-y-4">
                    {dayExtras.map((o) => {
                      const meal = day.meals[o.key];
                      const on = (extras[day.date] ?? []).includes(o.key);
                      const can = open && !!current && current !== ABSENT;
                      const picked = o.variants?.find((v) => v.key === (variants[day.date]?.[o.key] ?? o.variants?.[0]?.key));
                      const dishes = meal?.dishes.map((d) => pick(lang, d.ro, d.ru, d.en)).join(", ");
                      return (
                        <button
                          key={o.key}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          disabled={!can}
                          title={dishes || undefined}
                          onClick={() => toggleExtra(day.date, o.key, !on)}
                          className={`group flex flex-col items-center gap-1.5 text-center ${can ? "" : "opacity-50"}`}
                        >
                          <span
                            className={`relative block aspect-square w-full overflow-hidden rounded-[24px] transition-all ${
                              on ? `ring-[3px] ${optionStyle(o, o.key).ring}` : `ring-1 ring-slate-200 ${can ? "group-hover:ring-slate-300" : ""}`
                            }`}
                          >
                            <MealVisual option={o.key} opt={o} imageId={meal?.imageId} className="size-full" />
                            <span
                              className={`absolute top-2 right-2 flex size-5 items-center justify-center rounded-full transition-colors ${
                                on ? `${optionStyle(o, o.key).solid} text-white` : "bg-white/80 ring-1 ring-slate-300"
                              }`}
                            >
                              {on && <Check className="size-3.5" strokeWidth={3} />}
                            </span>
                          </span>
                          <span className="w-full">
                            <span className="block truncate text-sm font-semibold text-slate-800">{label(o.key)}</span>
                            {on && picked ? (
                              <span className="block truncate text-xs font-medium text-slate-600">{variantName(picked, lang)}</span>
                            ) : dishes ? (
                              <span className="block truncate text-xs text-slate-500">{dishes}</span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {/* Extras with types (bread): once ticked, pick the type here. */}
                  {dayExtras
                    .filter((o) => (o.variants?.length ?? 0) > 0 && (extras[day.date] ?? []).includes(o.key))
                    .map((o) => {
                      const picked = variants[day.date]?.[o.key] ?? o.variants![0].key;
                      return (
                        <div key={`types-${o.key}`} className="mt-3 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={label(o.key)}>
                          <span className="mr-1 text-sm font-medium text-slate-600">{label(o.key)}:</span>
                          {o.variants!.map((v) => {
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
                                  sel ? "bg-brand text-white" : "bg-card text-slate-700 ring-1 ring-slate-200 ring-inset hover:bg-slate-50"
                                }`}
                              >
                                {variantName(v, lang)}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                </div>
              )}

              {initial[day.date]?.byOther && initial[day.date]?.choice === current && (
                <p className="mt-2 text-xs text-slate-500">{t("order.changedByAccounting")}</p>
              )}
            </>
          )}
        </section>
      </div>

      {/* Day navigation and weekly actions */}
      <aside className="relative space-y-3 lg:sticky lg:top-20 lg:self-start">
        {open && !day.closed && <hr className="absolute inset-x-0 -top-2.5 border-slate-300 lg:hidden" />}
        {weekNav && <div className="hidden lg:block">{weekNav}</div>}
        <Card className={open ? "p-4" : "hidden p-4 lg:block"}>
          {/* Wide screens only: the days, also used to switch day (phones use the tabs at the top instead). */}
          <ul className="-mx-1.5 hidden space-y-1 lg:block">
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
            <div className="space-y-2 lg:mt-3 lg:border-t lg:border-slate-100 lg:pt-3">
              {canRepeat && (
                <button type="button" className={btn("secondary", "sm", "w-full justify-start")} disabled={offline} onClick={repeat}>
                  <History className="size-4" /> {t("order.repeatLastWeek")}
                </button>
              )}
              <button
                type="button"
                className={btn("secondary", "sm", "w-full justify-start")}
                disabled={!weekChoice || !!day.closed}
                onClick={() => current && weekChoice && save(openDays.map((d) => ({ date: d.date, choice: current })))}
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

      <dialog
        ref={photoDialog}
        aria-label={photo ? t("order.enlargePhoto", { name: photo.name }) : undefined}
        onClose={() => setPhoto(null)}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden bg-black p-0 text-white open:grid open:place-items-center"
      >
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/images/${photo.id}`} alt={photo.name} className="max-h-full max-w-full object-contain" />
        )}
        <button
          type="button"
          className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] grid size-11 place-items-center rounded-full bg-black/75 text-white ring-1 ring-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          onClick={() => photoDialog.current?.close()}
          aria-label={t("close")}
        >
          <X className="size-6" aria-hidden="true" />
        </button>
      </dialog>
    </div>
  );
}
