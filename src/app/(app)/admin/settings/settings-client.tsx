"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Trash2 } from "lucide-react";
import type { AppSettings } from "@/lib/settings";
import { addDays, formatDate, formatDateTime, formatWeekRange } from "@/lib/dates";
import { MEAL_OPTIONS } from "@/lib/meals";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { addClosedDay, removeClosedDay, saveDeadline, savePrices, saveWeekOverride } from "@/app/actions/settings";
import { OptionDot } from "@/components/meal-visual";
import { btn, Card, inputCls, labelCls } from "@/components/ui";

type Props = {
  settings: AppSettings;
  overrides: { weekStart: string; deadline: string }[];
  closed: { date: string; label: string }[];
  weeks: string[];
};

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-slate-500">{hint}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function SaveButton({ onClick, pending, done }: { onClick: () => void; pending: boolean; done: boolean }) {
  const { t } = useT();
  return (
    <button className={btn("primary", "md")} onClick={onClick} disabled={pending}>
      {done && <Check className="size-4" />}
      {done ? t("set.saved") : t("set.save")}
    </button>
  );
}

export function SettingsClient({ settings, overrides, closed, weeks }: Props) {
  const { t, lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const run = (key: string, fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      setDone(key);
      router.refresh();
      setTimeout(() => setDone(null), 1800);
    });

  // deadline
  const [daysBefore, setDaysBefore] = useState(settings.deadlineDaysBefore);
  const [time, setTime] = useState(settings.deadlineTime);
  // Weekday names for "days before Monday": 1 = Sunday … 7 = previous Monday
  const sampleMonday = "2026-11-09";
  // prices
  const [prices, setPrices] = useState(settings.prices);
  // override
  const [ovWeek, setOvWeek] = useState(weeks[1]);
  const [ovDate, setOvDate] = useState(addDays(weeks[1], -1));
  const [ovTime, setOvTime] = useState("20:00");
  // closed days
  const [cDate, setCDate] = useState("");
  const [cLabel, setCLabel] = useState("");

  return (
    <div className="space-y-4">
      <Section title={t("set.deadline")} hint={t("set.deadlineHint")}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-40 flex-1">
            <label className={labelCls}>{t("set.daysBefore")}</label>
            <select className={inputCls} value={daysBefore} onChange={(e) => setDaysBefore(Number(e.target.value))}>
              {[7, 6, 5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {formatDate(addDays(sampleMonday, -n), lang, { weekday: "long" })}
                </option>
              ))}
            </select>
          </div>
          <div className="w-32">
            <label className={labelCls}>{t("set.time")}</label>
            <input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <SaveButton pending={pending} done={done === "deadline"} onClick={() => run("deadline", () => saveDeadline(daysBefore, time))} />
        </div>
      </Section>

      <Section title={t("set.weekOverride")} hint={t("set.weekOverrideHint")}>
        {overrides.length > 0 && (
          <ul className="mb-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
            {overrides.map((o) => (
              <li key={o.weekStart} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                <span className="flex-1">
                  <span className="font-medium text-slate-900">{formatWeekRange(o.weekStart, lang)}</span>
                  <span className="text-slate-500"> → {formatDateTime(o.deadline, lang)}</span>
                </span>
                <button className={btn("ghost", "sm")} aria-label={t("set.remove")} onClick={() => run("ov", () => saveWeekOverride(o.weekStart, null))}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <label className={labelCls}>{t("set.week")}</label>
            <select className={inputCls} value={ovWeek} onChange={(e) => { setOvWeek(e.target.value); setOvDate(addDays(e.target.value, -1)); }}>
              {weeks.map((w) => (
                <option key={w} value={w}>{formatWeekRange(w, lang)}</option>
              ))}
            </select>
          </div>
          <div className="w-44">
            <label className={labelCls}>{t("set.newDeadline")}</label>
            <input type="date" className={inputCls} value={ovDate} onChange={(e) => setOvDate(e.target.value)} />
          </div>
          <div className="w-32">
            <label className={labelCls}>{t("set.time")}</label>
            <input type="time" className={inputCls} value={ovTime} onChange={(e) => setOvTime(e.target.value)} />
          </div>
          <SaveButton pending={pending} done={done === "ovs"} onClick={() => run("ovs", () => saveWeekOverride(ovWeek, `${ovDate}T${ovTime}`))} />
        </div>
      </Section>

      <Section title={t("set.closedDays")} hint={t("set.closedDaysHint")}>
        {closed.length > 0 ? (
          <ul className="mb-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
            {closed.map((c) => (
              <li key={c.date} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                <span className="flex-1">
                  <span className="font-medium text-slate-900 first-letter:uppercase">{formatDate(c.date, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
                  {c.label && <span className="text-slate-500"> · {c.label}</span>}
                </span>
                <button className={btn("ghost", "sm")} aria-label={t("set.remove")} onClick={() => run("cd", () => removeClosedDay(c.date))}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-slate-400">{t("set.none")}</p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <label className={labelCls}>{t("set.date")}</label>
            <input type="date" className={inputCls} value={cDate} onChange={(e) => setCDate(e.target.value)} />
          </div>
          <div className="min-w-40 flex-1">
            <label className={labelCls}>{t("set.label")}</label>
            <input className={inputCls} value={cLabel} onChange={(e) => setCLabel(e.target.value)} />
          </div>
          <button
            className={btn("primary", "md")}
            disabled={!cDate || pending}
            onClick={() => run("cda", async () => { await addClosedDay(cDate, cLabel); setCDate(""); setCLabel(""); })}
          >
            {t("set.add")}
          </button>
        </div>
      </Section>

      <Section title={t("set.prices")} hint={t("set.pricesHint")}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MEAL_OPTIONS.map((o) => (
            <div key={o}>
              <label className={`${labelCls} flex items-center gap-1.5`}><OptionDot option={o} />{t(`opt.${o}` as DictKey)}</label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                className={inputCls}
                value={prices[o] || ""}
                placeholder="0"
                onChange={(e) => setPrices({ ...prices, [o]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-end">
          <SaveButton pending={pending} done={done === "prices"} onClick={() => run("prices", () => savePrices(prices))} />
        </div>
      </Section>
    </div>
  );
}
