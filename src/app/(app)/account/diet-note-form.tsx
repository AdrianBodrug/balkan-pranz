"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { DIET_RESTRICTIONS, orderedRestrictions, type DietRestriction } from "@/lib/diet";
import { useT } from "@/lib/i18n/client";
import { saveMyDietRestrictions } from "@/app/actions/session";
import { btn } from "@/components/ui";

export function DietNoteForm({ initial, legacyNote }: { initial: string[]; legacyNote: string | null }) {
  const { t } = useT();
  const [selected, setSelected] = useState(() => orderedRestrictions(initial));
  const [saved, setSaved] = useState(selected);
  const [replaceLegacy, setReplaceLegacy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const changed = replaceLegacy || selected.join(",") !== saved.join(",");

  function toggle(restriction: DietRestriction, checked: boolean) {
    setSelected((current) => checked
      ? orderedRestrictions([...current, restriction])
      : current.filter((item) => item !== restriction));
    setDone(false);
  }

  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending || !changed) return;
      start(async () => {
        setError(false);
        const result = await saveMyDietRestrictions(selected, replaceLegacy);
        if (!result.ok) return setError(true);
        setSaved(selected);
        setReplaceLegacy(false);
        setDone(true);
      });
    }}>
      <fieldset disabled={pending}>
        <legend className="mb-2 text-sm font-medium text-slate-700">{t("diet.label")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DIET_RESTRICTIONS.map((restriction) => (
            <label key={restriction} className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-200">
              <input type="checkbox" className="size-4 shrink-0 accent-brand" checked={selected.includes(restriction)}
                onChange={(e) => toggle(restriction, e.target.checked)} />
              {t(`diet.restriction.${restriction}`)}
            </label>
          ))}
        </div>
        {legacyNote && (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <p>{t("diet.previousNote")} · {legacyNote}</p>
            <label className="mt-2 flex items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand" checked={replaceLegacy}
                onChange={(e) => { setReplaceLegacy(e.target.checked); setDone(false); }} />
              {t("diet.replaceNote")}
            </label>
          </div>
        )}
      </fieldset>
      <p className="text-xs text-slate-500">{t("diet.visibility")}</p>
      {error && <p role="alert" className="text-sm text-red-700">{t("error")}</p>}
      <button className={btn("primary", "md")} disabled={pending || !changed}>
        {done && <Check className="size-4" />}
        {done ? t("set.saved") : t("set.save")}
      </button>
    </form>
  );
}
