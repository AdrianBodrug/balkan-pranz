"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { saveMyDietNote } from "@/app/actions/session";
import { btn, inputCls } from "@/components/ui";

/** The employee's own allergies / diet notes for the kitchen. */
export function DietNoteForm({ initial }: { initial: string }) {
  const { t } = useT();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const changed = value.trim() !== saved.trim();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveMyDietNote(value);
          if (!r.ok) return;
          setSaved(value.trim());
          setValue(value.trim());
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        });
      }}
    >
      <label htmlFor="diet" className="block text-sm font-medium text-slate-700">{t("diet.label")}</label>
      <div className="flex gap-2">
        <input
          id="diet"
          className={inputCls}
          value={value}
          maxLength={160}
          placeholder={t("diet.placeholder")}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className={btn("primary", "md", "shrink-0")} disabled={pending || (!changed && !done)}>
          {done && <Check className="size-4" />}
          {done ? t("set.saved") : t("set.save")}
        </button>
      </div>
      <p className="text-xs text-slate-500">{t("diet.visibility")}</p>
    </form>
  );
}
