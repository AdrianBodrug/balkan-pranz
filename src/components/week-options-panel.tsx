"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CopyPlus, LoaderCircle, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { BUILTIN_KEYS, isBuiltin, optionName, variantName, type OptionKind, type WeekOption } from "@/lib/meals";
import type { DefaultExtra } from "@/lib/default-extras";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import {
  addOption,
  copyOptionsFromPreviousWeek,
  removeOption,
  resetOptions,
  restoreBuiltinOption,
  restoreDefaultExtra,
  updateOption,
  type OptionInput,
} from "@/app/actions/options";
import { OptionDot } from "./meal-visual";
import { VariantsEditor } from "./variants-editor";
import { btn, Card, inputCls, labelCls } from "./ui";

type Res = Awaited<ReturnType<typeof addOption>>;
const blank: OptionInput = { kind: "main", nameRo: "", nameRu: "", nameEn: "", price: "", variants: [] };

/** Per-week list of meal options: rename, remove, add main courses or opt-in extras. */
export function WeekOptionsPanel({
  week,
  options,
  customized,
  canCopyPrev,
  defaultExtras,
}: {
  week: string;
  options: WeekOption[];
  customized: boolean;
  canCopyPrev: boolean;
  defaultExtras: DefaultExtra[];
}) {
  const { t, lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<OptionInput>(blank);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<Res>, confirmKey?: DictKey, retry?: () => Promise<Res>) =>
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
      router.refresh();
    });

  const openEdit = (o: WeekOption) => {
    setError(null);
    setEditing(o.key);
    setForm({
      kind: o.kind,
      nameRo: o.nameRo ?? "",
      nameRu: o.nameRu ?? "",
      nameEn: o.nameEn ?? "",
      price: o.price != null ? String(o.price) : "",
      variants: (o.variants ?? []).map((v) => ({ key: v.key, nameRo: v.nameRo ?? "", nameRu: v.nameRu ?? "", nameEn: v.nameEn ?? "" })),
    });
  };

  const fields = (o?: WeekOption) => {
    const def = o && isBuiltin(o.key) ? { ro: t(`opt.${o.key}`), ru: "", en: "" } : null;
    const ph = (l: "ro" | "ru" | "en") => (def ? t("wo.defaultName", { name: optionName(undefined, o!.key, lang, t) }) : l === "ro" ? "Desert" : "");
    return (
      <div className="space-y-3">
        {!o && (
          <div>
            <p className={labelCls}>{t("wo.kind")}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["main", "extra"] as OptionKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={form.kind === k}
                  onClick={() => setForm({ ...form, kind: k })}
                  className={`rounded-xl p-3 text-left ring-1 ring-inset transition-colors ${form.kind === k ? "bg-brand-50 ring-brand" : "bg-card ring-slate-200 hover:ring-brand-300"}`}
                >
                  <span className="block text-sm font-semibold text-slate-900">{t(`opt.kind.${k}`)}</span>
                  <span className="block text-xs text-slate-500">{t(k === "main" ? "wo.kindMainHint" : "wo.kindExtraHint")}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {(["Ro", "Ru", "En"] as const).map((l) => (
            <div key={l}>
              <label className={labelCls}>{t(`wo.name${l}`)}</label>
              <input
                className={inputCls}
                maxLength={40}
                value={form[`name${l}`]}
                placeholder={ph(l.toLowerCase() as "ro" | "ru" | "en")}
                onChange={(e) => setForm({ ...form, [`name${l}`]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="max-w-48">
          <label className={labelCls}>{t("wo.price")}</label>
          <input className={inputCls} inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
        </div>
        {(o ? o.kind : form.kind) === "extra" && <VariantsEditor value={form.variants ?? []} onChange={(variants) => setForm({ ...form, variants })} />}
        {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btn("secondary", "sm")} onClick={() => setEditing(null)}>
            {t("emp.cancel")}
          </button>
          <button
            type="button"
            className={btn("primary", "sm")}
            disabled={pending}
            onClick={() => run(() => (o ? updateOption(week, o.key, form) : addOption(week, form)))}
          >
            {pending && <LoaderCircle className="size-4 animate-spin" />}
            {o ? t("emp.save") : t("wo.add")}
          </button>
        </div>
      </div>
    );
  };

  return (
    <Card className="mb-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-900">{t("wo.title")}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{customized ? t("wo.customized") : t("wo.hint")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCopyPrev && !customized && (
            <button type="button" className={btn("secondary", "sm")} disabled={pending} onClick={() => run(() => copyOptionsFromPreviousWeek(week))}>
              <CopyPlus className="size-4" /> {t("wo.copyPrev")}
            </button>
          )}
          {customized && (
            <button
              type="button"
              className={btn("ghost", "sm")}
              disabled={pending}
              onClick={() => run(() => resetOptions(week, false), "wo.resetConfirm", () => resetOptions(week, true))}
            >
              <RotateCcw className="size-4" /> {t("wo.reset")}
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
                  {o.price != null && ` · ${o.price} MDL`}
                  {(o.variants?.length ?? 0) > 0 && ` · ${o.variants!.map((v) => variantName(v, lang)).join(" / ")}`}
                </span>
              </span>
              <button type="button" className={btn("ghost", "sm", "w-9 px-0")} aria-label={t("emp.edit")} title={t("emp.edit")} onClick={() => openEdit(o)}>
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

      {customized && defaultExtras.some((x) => !options.some((o) => o.key === x.key)) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t("wo.restoreExtra")}</span>
          {defaultExtras
            .filter((x) => !options.some((o) => o.key === x.key))
            .map((x) => (
              <button
                key={x.key}
                type="button"
                disabled={pending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 ring-inset hover:ring-brand-300"
                onClick={() => run(() => restoreDefaultExtra(week, x.key))}
              >
                <Plus className="size-3.5" /> {optionName({ key: x.key, nameRo: x.nameRo, nameRu: x.nameRu, nameEn: x.nameEn }, x.key, lang, t)}
              </button>
            ))}
        </div>
      )}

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

      <div className="mt-3">
        {editing === "new" ? (
          <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200 ring-inset">{fields()}</div>
        ) : (
          <button
            type="button"
            className={btn("secondary", "sm")}
            onClick={() => {
              setError(null);
              setForm(blank);
              setEditing("new");
            }}
          >
            <Plus className="size-4" /> {t("wo.add")}
          </button>
        )}
      </div>
      {error && editing === null && <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
    </Card>
  );
}
