"use client";
import { Plus, X } from "lucide-react";
import type { VariantInput } from "@/lib/variants";
import { useT } from "@/lib/i18n/client";
import { btn, inputCls, labelCls } from "./ui";

/** Types an extra can come in (bread → Albă / Integrală / Neagră). Empty list = no choice of type. */
export function VariantsEditor({ value, onChange }: { value: VariantInput[]; onChange: (v: VariantInput[]) => void }) {
  const { t } = useT();
  const set = (i: number, k: "nameRo" | "nameRu" | "nameEn", s: string) => onChange(value.map((v, j) => (j === i ? { ...v, [k]: s } : v)));
  return (
    <div>
      <p className={labelCls}>{t("var.title")}</p>
      <p className="-mt-1 mb-2 text-xs text-slate-500">{t("var.hint")}</p>
      {value.length > 0 && (
        <div className="mb-2 space-y-2">
          {value.map((v, i) => (
            <div key={v.key ?? `new-${i}`} className="flex items-center gap-2">
              <div className="grid flex-1 grid-cols-3 gap-2">
                {(["nameRo", "nameRu", "nameEn"] as const).map((k) => (
                  <input
                    key={k}
                    className={inputCls}
                    maxLength={30}
                    value={v[k]}
                    placeholder={k === "nameRo" ? t("var.placeholder") : k === "nameRu" ? "RU" : "EN"}
                    aria-label={`${t("var.title")} ${i + 1} ${k.slice(4).toUpperCase()}`}
                    onChange={(e) => set(i, k, e.target.value)}
                  />
                ))}
              </div>
              <button
                type="button"
                className={btn("ghost", "sm", "w-9 shrink-0 px-0")}
                aria-label={t("set.remove")}
                title={t("set.remove")}
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className={btn("ghost", "sm")} onClick={() => onChange([...value, { nameRo: "", nameRu: "", nameEn: "" }])}>
        <Plus className="size-4" /> {t("var.add")}
      </button>
    </div>
  );
}
