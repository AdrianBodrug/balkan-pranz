"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, CalendarRange, Check, LayoutTemplate, Trash2 } from "lucide-react";
import { formatWeekRange } from "@/lib/dates";
import { useT } from "@/lib/i18n/client";
import { applyTemplate, deleteTemplate, saveTemplate } from "@/app/actions/templates";
import { btn, Card, inputCls, labelCls } from "./ui";

export type TemplateSummary = { id: number; name: string; meals: number };
export type UpcomingWeek = { week: string; hasMenu: boolean };

/**
 * Two steps, clearly apart:
 *  1. save the week you're looking at as a template;
 *  2. apply a saved template to one or more of the coming weeks (ticked below).
 */
export function TemplatesPanel({
  week,
  weekLabel,
  templates,
  hasMenu,
  upcoming,
}: {
  week: string;
  weekLabel: string;
  templates: TemplateSummary[];
  hasMenu: boolean;
  upcoming: UpcomingWeek[];
}) {
  const { t, lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState<number | "">(templates[0]?.id ?? "");
  const [name, setName] = useState("");
  const [targets, setTargets] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; where: "save" | "apply" } | null>(null);
  // Falls back to the first template, e.g. right after the first one was saved.
  const picked = templates.find((x) => x.id === pick) ?? templates[0];
  const toggle = (w: string) => setTargets((ts) => (ts.includes(w) ? ts.filter((x) => x !== w) : [...ts, w].sort()));

  const apply = () => {
    if (!picked) return;
    if (!targets.length) return setMsg({ ok: false, text: t("tpl.pickWeeks"), where: "apply" });
    const replacing = upcoming.filter((u) => targets.includes(u.week) && u.hasMenu);
    if (replacing.length && !confirm(t("tpl.replaceConfirm", { weeks: replacing.map((u) => formatWeekRange(u.week, lang)).join(", ") }))) return;
    start(async () => {
      const r = await applyTemplate(picked.id, targets);
      setMsg(r.ok ? { ok: true, text: t("tpl.appliedWeeks", { n: r.weeks ?? targets.length }), where: "apply" } : { ok: false, text: t("error"), where: "apply" });
      if (r.ok) setTargets([]);
      router.refresh();
    });
  };

  const save = () =>
    start(async () => {
      const r = await saveTemplate(week, name || `${t("tpl.defaultName")} ${weekLabel}`);
      if (!r.ok) return setMsg({ ok: false, text: r.error === "empty" ? t("tpl.empty") : t("error"), where: "save" });
      setName("");
      setMsg({ ok: true, text: t("tpl.saved", { n: r.meals ?? 0 }), where: "save" });
      router.refresh();
    });

  const remove = () =>
    picked &&
    confirm(t("tpl.deleteConfirm", { name: picked.name })) &&
    start(async () => {
      await deleteTemplate(picked.id);
      setPick(templates.find((x) => x.id !== picked.id)?.id ?? "");
      setMsg(null);
      router.refresh();
    });

  const note = (where: "save" | "apply") =>
    msg?.where === where && <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>;

  return (
    <Card className="mb-5 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <LayoutTemplate className="size-4 text-slate-400" /> {t("tpl.title")}
      </h2>
      <p className="mt-0.5 text-sm text-slate-500">{t("tpl.hint")}</p>

      {/* Step 1: save this week */}
      <div className="mt-4 rounded-xl p-3.5 ring-1 ring-slate-200 ring-inset">
        <p className="text-sm font-semibold text-slate-800">
          <span className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-brand-50 text-xs text-brand-700">1</span>
          {t("tpl.step1", { week: weekLabel })}
        </p>
        <div className="mt-2.5 flex gap-2">
          <input
            aria-label={t("tpl.name")}
            className={inputCls}
            value={name}
            maxLength={60}
            placeholder={`${t("tpl.defaultName")} ${weekLabel}`}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={btn("secondary", "md", "shrink-0")} disabled={pending || !hasMenu} onClick={save}>
            <BookmarkPlus className="size-4" /> {t("tpl.save")}
          </button>
        </div>
        {!hasMenu && <p className="mt-2 text-xs text-slate-500">{t("tpl.empty")}</p>}
        {note("save")}
      </div>

      {/* Step 2: apply to coming weeks */}
      <div className="mt-3 rounded-xl p-3.5 ring-1 ring-slate-200 ring-inset">
        <p className="text-sm font-semibold text-slate-800">
          <span className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-brand-50 text-xs text-brand-700">2</span>
          {t("tpl.step2")}
        </p>
        {templates.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">{t("tpl.none")}</p>
        ) : (
          <>
            <div className="mt-2.5 flex items-center gap-2">
              <select
                aria-label={t("tpl.use")}
                className={`${inputCls} min-w-0 flex-1`}
                value={picked?.id ?? ""}
                onChange={(e) => {
                  setPick(Number(e.target.value));
                  setMsg(null);
                }}
              >
                {templates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {t("tpl.meals", { n: x.meals })}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={btn("destructive", "md", "w-11 shrink-0 p-0")}
                disabled={pending || !picked}
                onClick={remove}
                aria-label={t("set.remove")}
                title={t("set.remove")}
              >
                <Trash2 className="size-4 shrink-0" />
              </button>
            </div>
            <p className={`${labelCls} mt-3 flex items-center gap-1.5`}>
              <CalendarRange className="size-4 text-slate-400" /> {t("tpl.onWeeks")}
            </p>
            <div className="flex flex-wrap gap-2">
              {upcoming.map((u) => {
                const on = targets.includes(u.week);
                return (
                  <button
                    key={u.week}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(u.week)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium ring-1 ring-inset transition-colors ${
                      on ? "bg-brand-50 text-brand-800 ring-brand" : "bg-card text-slate-700 ring-slate-200 hover:ring-brand-300"
                    }`}
                  >
                    <span className={`flex size-4 items-center justify-center rounded border ${on ? "border-brand bg-brand text-white" : "border-slate-300"}`}>
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    {formatWeekRange(u.week, lang)}
                    {u.hasMenu && <span className="rounded bg-amber-50 px-1.5 text-[11px] font-semibold text-amber-700">{t("tpl.hasMenu")}</span>}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex justify-end">
              <button className={btn("primary", "md")} disabled={pending || !picked} onClick={apply}>
                {targets.length > 1 ? t("tpl.applyN", { n: targets.length }) : t("tpl.apply")}
              </button>
            </div>
            {note("apply")}
          </>
        )}
      </div>
    </Card>
  );
}
