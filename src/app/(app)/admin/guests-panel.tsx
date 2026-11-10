"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, UserPlus } from "lucide-react";
import type { GuestMeal } from "@/lib/guests";
import { formatDate } from "@/lib/dates";
import { isOfferedOn, optionName, type WeekOption } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { addGuestMeal, removeGuestMeal } from "@/app/actions/guests";
import { OptionDot } from "@/components/meal-visual";
import { btn, Card, inputCls, labelCls } from "@/components/ui";

/** Meals for visitors, trainees or a training day: added by accounting, counted in every total. */
export function GuestsPanel({
  days,
  closed,
  options,
  guests,
}: {
  days: string[];
  closed: Record<string, string | null>;
  options: WeekOption[];
  guests: GuestMeal[];
}) {
  const { t, lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const mains = (date: string) => options.filter((o) => o.kind === "main" && isOfferedOn(o, date));
  const openDays = days.filter((d) => !closed[d]);
  const blank = { date: openDays[0] ?? days[0], name: "", choice: mains(openDays[0] ?? days[0])[0]?.key ?? "", quantity: "1", note: "" };
  const [form, setForm] = useState<typeof blank | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byKey = new Map(options.map((o) => [o.key, o]));

  const save = () =>
    form &&
    start(async () => {
      setError(null);
      const r = await addGuestMeal({ ...form, quantity: Number(form.quantity) });
      if (!r.ok) {
        setError(r.error === "nameRequired" ? t("guest.nameRequired") : r.error === "closed" ? t("order.closedDay") : t("error"));
        return;
      }
      setForm(null);
      router.refresh();
    });

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{t("guest.title")}</h2>
        {!form && openDays.length > 0 && (
          <button className={btn("secondary", "sm")} onClick={() => setForm(blank)}>
            <UserPlus className="size-4" /> {t("guest.add")}
          </button>
        )}
      </div>
      <Card className="p-4">
        {guests.length === 0 && !form && <p className="text-sm text-slate-500">{t("guest.none")}</p>}
        {guests.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {guests.map((g) => (
              <li key={g.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-20 shrink-0 text-slate-500 first-letter:uppercase">{formatDate(g.date, lang, { weekday: "short", day: "numeric" })}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-slate-900">{g.name}</span>
                  {g.note && <span className="text-slate-500"> · {g.note}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-slate-700">
                  <OptionDot option={g.choice} opt={byKey.get(g.choice)} />
                  {g.quantity} × {optionName(byKey.get(g.choice), g.choice, lang, t)}
                </span>
                <button
                  className={btn("ghost", "sm", "w-9 shrink-0 px-0")}
                  aria-label={t("set.remove")}
                  title={t("set.remove")}
                  disabled={pending}
                  onClick={() =>
                    confirm(t("guest.removeConfirm", { name: g.name })) &&
                    start(async () => {
                      await removeGuestMeal(g.id);
                      router.refresh();
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {form && (
          <div className={guests.length ? "mt-3 border-t border-slate-100 pt-4" : ""}>
            <div className="grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
              <div>
                <label htmlFor="g-date" className={labelCls}>{t("set.date")}</label>
                <select id="g-date" className={inputCls} value={form.date} onChange={(e) => {
                  const date = e.target.value;
                  const available = mains(date);
                  setForm({ ...form, date, choice: available.some((o) => o.key === form.choice) ? form.choice : available[0]?.key ?? "" });
                }}>
                  {openDays.map((d) => (
                    <option key={d} value={d}>{formatDate(d, lang, { weekday: "long", day: "numeric" })}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="g-name" className={labelCls}>{t("guest.name")}</label>
                <input
                  id="g-name"
                  className={inputCls}
                  value={form.name}
                  maxLength={80}
                  placeholder={t("guest.namePlaceholder")}
                  autoFocus
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="g-qty" className={labelCls}>{t("guest.quantity")}</label>
                <input
                  id="g-qty"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={200}
                  className={inputCls}
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="g-choice" className={labelCls}>{t("guest.option")}</label>
                <select id="g-choice" className={inputCls} value={form.choice} onChange={(e) => setForm({ ...form, choice: e.target.value })}>
                  {mains(form.date).map((o) => (
                    <option key={o.key} value={o.key}>{optionName(o, o.key, lang, t)}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="g-note" className={labelCls}>{t("guest.note")}</label>
                <input
                  id="g-note"
                  className={inputCls}
                  value={form.note}
                  maxLength={160}
                  placeholder={t("diet.placeholder")}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </div>
            </div>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <div className="mt-3 flex justify-end gap-2">
              <button className={btn("ghost", "md")} onClick={() => { setForm(null); setError(null); }}>{t("emp.cancel")}</button>
              <button className={btn("primary", "md")} disabled={pending} onClick={save}>
                <Plus className="size-4" /> {t("set.add")}
              </button>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
