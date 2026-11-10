"use client";
import { useState, useTransition, type RefObject } from "react";
import { CopyPlus, LoaderCircle, Pencil, Plus, Sandwich, SlidersHorizontal, Trash2, UtensilsCrossed, X } from "lucide-react";
import { BUILTIN_KEYS, isBuiltin, isOfferedOn, optionName, variantName, type WeekOption } from "@/lib/meals";
import { formatDate, workDays } from "@/lib/dates";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import {
  addBread,
  addOption,
  copyOptionsFromPreviousWeek,
  removeOption,
  restoreBuiltinOption,
  updateOption,
  type OptionInput,
} from "@/app/actions/options";
import { OptionDot } from "./meal-visual";
import { VariantsEditor } from "./variants-editor";
import { btn, inputCls, labelCls } from "./ui";

type Res = Awaited<ReturnType<typeof addOption>>;
const blank: OptionInput = { nameRo: "", nameRu: "", nameEn: "", price: "", variants: [] };

/** Add options for one day or manage the options already saved for the week. */
export function WeekOptionsPanel({
  week,
  options,
  customized,
  canCopyPrev,
  date,
  dialog,
}: {
  week: string;
  options: WeekOption[];
  customized: boolean;
  canCopyPrev: boolean;
  date: string;
  dialog: RefObject<HTMLDialogElement | null>;
}) {
  const { t, lang } = useT();
  const [view, setView] = useState<"add" | "main" | "manage">("add");
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<OptionInput>(blank);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<Res>, confirmKey?: DictKey, retry?: () => Promise<Res>, close = false) =>
    start(async () => {
      setError(null);
      let res = await fn();
      if (!res.ok && "confirm" in res) {
        if (!confirm(t(confirmKey ?? "wo.removeConfirm", { n: res.confirm }))) return;
        res = await retry!();
      }
      if (!res.ok) {
        const e = "error" in res ? res.error : "invalid";
        setError(e === "lastMain" ? t("wo.lastMain") : e === "nameRequired" ? t("wo.nameRequired") : t("error"));
        return;
      }
      setEditing(null);
      if (close) dialog.current?.close();
    });

  const openEdit = (o: WeekOption) => {
    setError(null);
    setEditing(o.key);
    setForm({
      nameRo: o.nameRo ?? "",
      nameRu: o.nameRu ?? "",
      nameEn: o.nameEn ?? "",
      price: o.price != null ? String(o.price) : "",
      variants: (o.variants ?? []).map((v) => ({ key: v.key, nameRo: v.nameRo ?? "", nameRu: v.nameRu ?? "", nameEn: v.nameEn ?? "" })),
    });
  };

  const fields = (o?: WeekOption) => {
    const placeholder = o && isBuiltin(o.key) ? t("wo.defaultName", { name: optionName(undefined, o.key, lang, t) }) : "";
    return (
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        run(() => o ? updateOption(week, o.key, form) : addOption(date, form), undefined, undefined, !o);
      }}>
        <div className="grid gap-3 sm:grid-cols-3">
          {(["Ro", "Ru", "En"] as const).map((l) => (
            <label key={l}>
              <span className={labelCls}>{t(`wo.name${l}`)}</span>
              <input
                className={inputCls}
                maxLength={40}
                value={form[`name${l}`]}
                placeholder={placeholder}
                autoFocus={!o && l === "Ro"}
                onChange={(e) => setForm({ ...form, [`name${l}`]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <label className="block max-w-48">
          <span className={labelCls}>{t("wo.price")}</span>
          <input className={inputCls} inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
        </label>
        {o?.kind === "extra" && <VariantsEditor value={form.variants ?? []} onChange={(variants) => setForm({ ...form, variants })} />}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btn("secondary", "sm")} disabled={pending} onClick={() => { setError(null); setEditing(null); if (!o) setView("add"); }}>
            {t("emp.cancel")}
          </button>
          <button
            type="submit"
            className={btn("primary", "sm")}
            disabled={pending}
          >
            {pending && <LoaderCircle className="size-4 animate-spin" />}
            {o ? t("emp.save") : t("wo.add")}
          </button>
        </div>
      </form>
    );
  };

  const breadOffered = options.some((o) => o.key === "bread" && isOfferedOn(o, date));

  return (
    <dialog
      ref={dialog}
      aria-labelledby="menu-options-title"
      aria-describedby={view === "manage" ? undefined : "menu-options-date"}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl bg-card p-4 text-slate-900 shadow-xl ring-1 ring-slate-200 backdrop:bg-black/40 sm:p-5"
      onClose={() => { setView("add"); setEditing(null); setForm(blank); setError(null); }}
      onCancel={(e) => { if (pending) e.preventDefault(); }}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="menu-options-title" className="text-lg font-semibold">
            {t(view === "manage" ? "wo.title" : view === "main" ? "wo.addMain" : "wo.add")}
          </h2>
          {view !== "manage" && (
            <p id="menu-options-date" className="text-sm text-slate-500 first-letter:uppercase">{formatDate(date, lang)}</p>
          )}
        </div>
        <button type="button" aria-label={t("close")} className={btn("ghost", "sm", "size-10 shrink-0 px-0")} disabled={pending} onClick={() => dialog.current?.close()}>
          <X className="size-5" />
        </button>
      </div>
      {view === "main" && fields()}
      {view === "add" && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={pending} className={btn("secondary", "md", "min-h-11 justify-start")} onClick={() => { setError(null); setForm(blank); setView("main"); }}>
              <UtensilsCrossed className="size-4" /> {t("wo.addMain")}
            </button>
            <button type="button" disabled={pending || breadOffered} className={btn("secondary", "md", "min-h-11 justify-start")} onClick={() => run(() => addBread(date), undefined, undefined, true)}>
              {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Sandwich className="size-4" />}
              {t(breadOffered ? "wo.breadAdded" : "wo.addBread")}
            </button>
          </div>
          <button type="button" disabled={pending} className={btn("ghost", "md", "mt-3")} onClick={() => { setError(null); setView("manage"); }}>
            <SlidersHorizontal className="size-4" /> {t("wo.manage")}
          </button>
        </>
      )}
      {view === "manage" && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="mt-0.5 text-sm text-slate-500">{customized ? t("wo.customized") : t("wo.hint")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canCopyPrev && !customized && (
                <button type="button" className={btn("secondary", "sm")} disabled={pending} onClick={() => run(() => copyOptionsFromPreviousWeek(week))}>
                  <CopyPlus className="size-4" /> {t("wo.copyPrev")}
                </button>
              )}
            </div>
          </div>

          <ul className="mt-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200 ring-inset">
            {options.map((o) => (
              <li key={o.key} className="px-3.5 py-2.5">
                <div className="flex items-center gap-3">
                  <OptionDot option={o.key} opt={o} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{optionName(o, o.key, lang, t)}</span>
                    <span className="block text-xs text-slate-500">
                      {t(`opt.kind.${o.kind}`)}
                      {o.weekdays != null && ` · ${workDays(week).filter((d) => isOfferedOn(o, d)).map((d) => formatDate(d, lang, { weekday: "short" })).join(", ")}`}
                      {o.price != null && ` · ${o.price} MDL`}
                      {(o.variants?.length ?? 0) > 0 && ` · ${o.variants!.map((v) => variantName(v, lang)).join(" / ")}`}
                    </span>
                  </span>
                  <button type="button" className={btn("ghost", "sm", "w-9 px-0")} disabled={pending} aria-label={t("emp.edit")} title={t("emp.edit")} onClick={() => openEdit(o)}>
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={btn("ghost", "sm", "w-9 px-0")}
                    aria-label={t("set.remove")}
                    title={t("set.remove")}
                    disabled={pending}
                    onClick={() => run(() => removeOption(week, o.key, false), "wo.removeConfirm", () => removeOption(week, o.key, true))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                {editing === o.key && <div className="mt-3 border-t border-slate-100 pt-3">{fields(o)}</div>}
              </li>
            ))}
          </ul>

          {customized && BUILTIN_KEYS.some((k) => !options.some((o) => o.key === k)) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t("wo.restore")}</span>
              {BUILTIN_KEYS.filter((k) => !options.some((o) => o.key === k)).map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={pending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 ring-inset hover:ring-brand-300"
                  onClick={() => run(() => restoreBuiltinOption(week, k))}
                >
                  <Plus className="size-3.5" />
                  <OptionDot option={k} /> {t(`opt.${k}`)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {error && view !== "main" && editing === null && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
    </dialog>
  );
}
