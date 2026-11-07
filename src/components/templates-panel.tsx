"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, LayoutTemplate, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { applyTemplate, deleteTemplate, saveTemplate } from "@/app/actions/templates";
import { btn, Card, inputCls, labelCls } from "./ui";

export type TemplateSummary = { id: number; name: string; meals: number };

/** Save this week's menu as a template, or fill this week from one. */
export function TemplatesPanel({
  week,
  weekLabel,
  templates,
  hasMenu,
}: {
  week: string;
  weekLabel: string;
  templates: TemplateSummary[];
  hasMenu: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState<number | "">(templates[0]?.id ?? "");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Falls back to the first template, e.g. right after the first one was saved.
  const picked = templates.find((x) => x.id === pick) ?? templates[0];

  const apply = () =>
    picked &&
    (!hasMenu || confirm(t("tpl.applyConfirm", { name: picked.name }))) &&
    start(async () => {
      const r = await applyTemplate(picked.id, week);
      setMsg(r.ok ? { ok: true, text: t("tpl.applied", { n: r.meals ?? 0 }) } : { ok: false, text: t("error") });
      router.refresh();
    });

  const save = () =>
    start(async () => {
      const r = await saveTemplate(week, name || `${t("tpl.defaultName")} ${weekLabel}`);
      if (!r.ok) {
        setMsg({ ok: false, text: r.error === "empty" ? t("tpl.empty") : t("error") });
        return;
      }
      setName("");
      setMsg({ ok: true, text: t("tpl.saved", { n: r.meals ?? 0 }) });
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

  return (
    <Card className="mb-5 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <LayoutTemplate className="size-4 text-slate-400" /> {t("tpl.title")}
      </h2>
      <p className="mt-0.5 text-sm text-slate-500">{t("tpl.hint")}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <label htmlFor="tpl-pick" className={labelCls}>{t("tpl.use")}</label>
          {templates.length === 0 ? (
            <p className="text-sm text-slate-400">{t("tpl.none")}</p>
          ) : (
            <div className="flex gap-2">
              <select id="tpl-pick" className={inputCls} value={picked?.id ?? ""} onChange={(e) => { setPick(Number(e.target.value)); setMsg(null); }}>
                {templates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {t("tpl.meals", { n: x.meals })}
                  </option>
                ))}
              </select>
              <button className={btn("primary", "md", "shrink-0")} disabled={pending || !picked} onClick={apply}>
                {t("tpl.apply")}
              </button>
              <button className={btn("ghost", "md", "w-10 shrink-0 px-0")} disabled={pending || !picked} onClick={remove} aria-label={t("set.remove")} title={t("set.remove")}>
                <Trash2 className="size-4" />
              </button>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="tpl-name" className={labelCls}>{t("tpl.saveAs")}</label>
          <div className="flex gap-2">
            <input
              id="tpl-name"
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
        </div>
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </Card>
  );
}
