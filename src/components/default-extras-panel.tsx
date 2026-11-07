"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Coffee, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import type { DefaultExtra } from "@/lib/default-extras";
import { optionName, variantName } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { removeDefaultExtra, saveDefaultExtra, type DefaultExtraInput } from "@/app/actions/default-extras";
import { VariantsEditor } from "./variants-editor";
import { btn, Card, inputCls, labelCls } from "./ui";

const blank: DefaultExtraInput = { nameRo: "", nameRu: "", nameEn: "", price: "", variants: [] };

/**
 * Extras offered every week (bread with its types, coffee …). Changes apply to every week from this
 * one on that still uses the default list; a week with its own list is edited above.
 */
export function DefaultExtrasPanel({ extras }: { extras: DefaultExtra[] }) {
  const { t, lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<DefaultExtraInput>(blank);
  const [error, setError] = useState<string | null>(null);
  const name = (x: DefaultExtra) => optionName({ key: x.key, nameRo: x.nameRo, nameRu: x.nameRu, nameEn: x.nameEn }, x.key, lang, t);

  const open = (x?: DefaultExtra) => {
    setError(null);
    setEditing(x ? x.key : "new");
    setForm(
      x
        ? {
            nameRo: x.nameRo ?? "",
            nameRu: x.nameRu ?? "",
            nameEn: x.nameEn ?? "",
            price: x.price != null ? String(x.price) : "",
            variants: (x.variants ?? []).map((v) => ({ key: v.key, nameRo: v.nameRo ?? "", nameRu: v.nameRu ?? "", nameEn: v.nameEn ?? "" })),
          }
        : blank,
    );
  };

  const save = () =>
    start(async () => {
      const r = await saveDefaultExtra(editing === "new" ? null : editing, form);
      if (!r.ok) return setError(r.error === "nameRequired" ? t("wo.nameRequired") : t("error"));
      setEditing(null);
      router.refresh();
    });

  const formUi = (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {(["Ro", "Ru", "En"] as const).map((l) => (
          <div key={l}>
            <label className={labelCls}>{t(`wo.name${l}`)}</label>
            <input
              className={inputCls}
              maxLength={40}
              value={form[`name${l}`]}
              placeholder={l === "Ro" ? "Pâine" : ""}
              onChange={(e) => setForm({ ...form, [`name${l}`]: e.target.value })}
            />
          </div>
        ))}
      </div>
      <div className="max-w-48">
        <label className={labelCls}>{t("wo.price")}</label>
        <input className={inputCls} inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
      </div>
      <VariantsEditor value={form.variants} onChange={(variants) => setForm({ ...form, variants })} />
      {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={btn("secondary", "sm")} onClick={() => setEditing(null)}>
          {t("emp.cancel")}
        </button>
        <button type="button" className={btn("primary", "sm")} disabled={pending} onClick={save}>
          {pending && <LoaderCircle className="size-4 animate-spin" />}
          {editing === "new" ? t("wo.add") : t("emp.save")}
        </button>
      </div>
    </div>
  );

  return (
    <Card className="mb-4 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <Coffee className="size-4 text-slate-400" /> {t("dx.title")}
      </h2>
      <p className="mt-0.5 text-sm text-slate-500">{t("dx.hint")}</p>

      {extras.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200 ring-inset">
          {extras.map((x) => (
            <li key={x.key} className="px-3.5 py-2.5">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{name(x)}</span>
                  <span className="block text-xs text-slate-500">
                    {(x.variants?.length ?? 0) > 0 ? x.variants!.map((v) => variantName(v, lang)).join(" / ") : t("dx.noTypes")}
                    {x.price != null && ` · ${x.price} MDL`}
                  </span>
                </span>
                <button type="button" className={btn("ghost", "sm", "w-9 px-0")} aria-label={t("emp.edit")} title={t("emp.edit")} onClick={() => open(x)}>
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  className={btn("ghost", "sm", "w-9 px-0")}
                  aria-label={t("set.remove")}
                  title={t("set.remove")}
                  disabled={pending}
                  onClick={() =>
                    confirm(t("dx.removeConfirm", { name: name(x) })) &&
                    start(async () => {
                      await removeDefaultExtra(x.key);
                      router.refresh();
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              {editing === x.key && <div className="mt-3 border-t border-slate-100 pt-3">{formUi}</div>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-slate-400">{t("set.none")}</p>
      )}

      <div className="mt-3">
        {editing === "new" ? (
          <div className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200 ring-inset">{formUi}</div>
        ) : (
          <button type="button" className={btn("secondary", "sm")} onClick={() => open()}>
            <Plus className="size-4" /> {t("dx.add")}
          </button>
        )}
      </div>
    </Card>
  );
}
