"use client";
import { useRef, useState, useTransition } from "react";
import { Camera, Check, ChevronDown, Copy, LoaderCircle, Trash2 } from "lucide-react";
import type { MealOption } from "@/lib/db/schema";
import type { DayMenu, MealInfo } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { MEAL_OPTIONS } from "@/lib/meals";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { removeMealImage, saveMeal, uploadMealImage, type MealInput } from "@/app/actions/menu";
import { MealVisual, OptionDot } from "./meal-visual";
import { btn, Card, inputCls, labelCls } from "./ui";

const textareaCls = inputCls.replace("h-11", "min-h-28 py-2.5 leading-relaxed");

function toInput(m?: MealInfo): MealInput {
  return {
    dishesRo: m?.dishes.map((d) => d.ro).join("\n") ?? "",
    dishesRu: m?.dishes.map((d) => d.ru).join("\n") ?? "",
    noteRo: m?.noteRo ?? "",
    noteRu: m?.noteRu ?? "",
  };
}

export function MenuEditor({ menu }: { menu: DayMenu[] }) {
  const { lang, t } = useT();
  return (
    <div className="space-y-3">
      {menu.map((day, i) => {
        const filled = MEAL_OPTIONS.filter((o) => (day.meals[o]?.dishes.length ?? 0) > 0).length;
        return (
          <details key={day.date} open={i === 0} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-slate-200 group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
              <span className="flex-1 font-semibold text-slate-900 first-letter:uppercase">{formatDate(day.date, lang)}</span>
              {day.closed ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{t("menu.closedDay")}</span>
              ) : (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${filled === 4 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {filled}/4
                </span>
              )}
              <ChevronDown className="size-5 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-3 rounded-b-2xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:p-4 lg:grid-cols-2">
              {MEAL_OPTIONS.map((opt) => (
                <MealForm key={opt} date={day.date} option={opt} day={day} />
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function MealForm({ date, option, day }: { date: string; option: MealOption; day: DayMenu }) {
  const { t } = useT();
  const meal = day.meals[option];
  const [saved, setSaved] = useState<MealInput>(() => toInput(meal));
  const [v, setV] = useState<MealInput>(saved);
  const [imageId, setImageId] = useState(meal?.imageId ?? null);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [saving, startSave] = useTransition();
  const [uploading, startUpload] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const others = MEAL_OPTIONS.filter((o) => o !== option && (day.meals[o]?.dishes.length ?? 0) > 0);

  const set = (k: keyof MealInput) => (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    setV({ ...v, [k]: e.target.value });
    setStatus("idle");
  };

  const onSave = () =>
    startSave(async () => {
      const res = await saveMeal(date, option, v);
      if (res.ok) {
        setSaved(v);
        setStatus("saved");
      } else setStatus("error");
    });

  const onFile = (file?: File) => {
    if (!file) return;
    startUpload(async () => {
      const blob = await resizeImage(file);
      const fd = new FormData();
      fd.append("file", blob, "photo.jpg");
      const res = await uploadMealImage(date, option, fd);
      if (res.ok) setImageId(res.imageId);
      else setStatus("error");
    });
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <OptionDot option={option} />
        <h3 className="flex-1 font-semibold text-slate-900">{t(`opt.${option}` as DictKey)}</h3>
        {others.length > 0 && (
          <label className="relative flex items-center gap-1 text-xs font-medium text-slate-500">
            <Copy className="size-3.5" />
            <select
              className="appearance-none bg-transparent pr-1 outline-none hover:text-slate-800"
              value=""
              onChange={(e) => {
                const src = day.meals[e.target.value as MealOption];
                if (src) setV({ ...toInput(src), noteRo: v.noteRo, noteRu: v.noteRu });
              }}
            >
              <option value="" disabled>
                {t("menu.copyFrom")}…
              </option>
              {others.map((o) => (
                <option key={o} value={o}>
                  {t(`opt.${o}` as DictKey)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="space-y-3 p-4">
        <div className="flex gap-3">
          <MealVisual option={option} imageId={imageId} className="size-20 shrink-0 rounded-xl" />
          <div className="flex flex-col justify-center gap-2">
            <span className="text-sm font-medium text-slate-700">{t("menu.photo")}</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn("secondary", "sm")} onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}
                {imageId ? t("menu.changePhoto") : t("menu.addPhoto")}
              </button>
              {imageId && (
                <button
                  type="button"
                  className={btn("ghost", "sm")}
                  onClick={() =>
                    startUpload(async () => {
                      await removeMealImage(date, option);
                      setImageId(null);
                    })
                  }
                  aria-label={t("menu.removePhoto")}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>{t("menu.dishesRo")}</label>
            <textarea className={textareaCls} value={v.dishesRo} onChange={set("dishesRo")} rows={4} />
          </div>
          <div>
            <label className={labelCls}>{t("menu.dishesRu")}</label>
            <textarea className={textareaCls} value={v.dishesRu} onChange={set("dishesRu")} rows={4} lang="ru" />
          </div>
          <div>
            <label className={labelCls}>{t("menu.noteRo")}</label>
            <input className={inputCls} value={v.noteRo} onChange={set("noteRo")} />
          </div>
          <div>
            <label className={labelCls}>{t("menu.noteRu")}</label>
            <input className={inputCls} value={v.noteRu} onChange={set("noteRu")} lang="ru" />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3">
          {status === "saved" && !dirty && (
            <span className="flex items-center gap-1 text-sm font-medium text-emerald-700">
              <Check className="size-4" /> {t("menu.saved")}
            </span>
          )}
          {status === "error" && <span className="text-sm text-red-600">{t("error")}</span>}
          <button type="button" className={btn("primary", "sm")} disabled={!dirty || saving} onClick={onSave}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            {t("menu.save")}
          </button>
        </div>
      </div>
    </Card>
  );
}

/** Downscale photos in the browser so uploads are small (phones produce 5–10 MB images). */
async function resizeImage(file: File, max = 1280): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.82));
}
