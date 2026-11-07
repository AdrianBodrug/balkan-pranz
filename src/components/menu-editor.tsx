"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ChevronDown, Copy, CopyPlus, LoaderCircle, Trash2 } from "lucide-react";
import type { MealOption } from "@/lib/db/schema";
import type { DayMenu, MealInfo } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { optionName, type WeekOption } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { copyMealToDays, removeMealImage, saveMeal, uploadMealImage, type MealInput } from "@/app/actions/menu";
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

export function MenuEditor({ menu, options }: { menu: DayMenu[]; options: WeekOption[] }) {
  const { lang, t } = useT();
  return (
    <div className="space-y-3">
      {menu.map((day, i) => {
        const filled = options.filter((o) => (day.meals[o.key]?.dishes.length ?? 0) > 0).length;
        return (
          <details key={day.date} open={i === 0} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl bg-card px-4 py-3.5 ring-1 ring-slate-200 group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
              <span className="flex-1 font-semibold text-slate-900 first-letter:uppercase">{formatDate(day.date, lang)}</span>
              {day.closed ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{t("menu.closedDay")}</span>
              ) : (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${filled === options.length ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {filled}/{options.length}
                </span>
              )}
              <ChevronDown className="size-5 text-slate-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-3 rounded-b-2xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:p-4 lg:grid-cols-2">
              {options.map(({ key: opt }) => (
                <MealForm key={`${opt}-${day.meals[opt]?.updatedAt ?? "new"}`} date={day.date} option={opt} day={day} week={menu} options={options} />
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function MealForm({
  date,
  option,
  day,
  week,
  options,
}: {
  date: string;
  option: MealOption;
  day: DayMenu;
  week: DayMenu[];
  options: WeekOption[];
}) {
  const { t, lang } = useT();
  const meal = day.meals[option];
  const [saved, setSaved] = useState<MealInput>(() => toInput(meal));
  const [v, setV] = useState<MealInput>(saved);
  const [imageId, setImageId] = useState(meal?.imageId ?? null);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [hasRow, setHasRow] = useState(!!meal);
  const [saving, startSave] = useTransition();
  const [uploading, startUpload] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const opt = options.find((o) => o.key === option);
  const nameOf = (k: string) => optionName(options.find((o) => o.key === k), k, lang, t);
  const others = options.map((o) => o.key).filter((o) => o !== option && (day.meals[o]?.dishes.length ?? 0) > 0);

  const set = (k: keyof MealInput) => (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    setV({ ...v, [k]: e.target.value });
    setStatus("idle");
  };

  const onSave = () =>
    startSave(async () => {
      const res = await saveMeal(date, option, v);
      if (res.ok) {
        setSaved(v);
        setHasRow(true);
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
      if (res.ok) {
        setImageId(res.imageId);
        setHasRow(true);
      }
      else setStatus("error");
    });
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <OptionDot option={option} opt={opt} />
        <h3 className="flex-1 font-semibold text-slate-900">
          {nameOf(option)}
          {opt?.kind === "extra" && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-wide text-slate-500 uppercase">extra</span>}
        </h3>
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
                  {nameOf(o)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="space-y-3 p-4">
        <div className="flex gap-3">
          <MealVisual option={option} opt={opt} imageId={imageId} className="size-20 shrink-0 rounded-xl" />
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
        <div className="flex flex-wrap items-center justify-end gap-3">
          <CopyToDays
            date={date}
            option={option}
            week={week}
            hasPhoto={!!imageId}
            hasContent={saved.dishesRo.trim() !== "" || saved.dishesRu.trim() !== "" || saved.noteRo !== "" || saved.noteRu !== ""}
            disabledReason={dirty ? t("menu.copySaveFirst") : !hasRow ? t("menu.empty") : null}
          />
          <span className="flex-1" />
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

/** "Copy to other days": same option (e.g. Obișnuit) on other days of the week; dishes and/or photo. */
function CopyToDays({
  date,
  option,
  week,
  hasPhoto,
  hasContent,
  disabledReason,
}: {
  date: string;
  option: MealOption;
  week: DayMenu[];
  hasPhoto: boolean;
  hasContent: boolean;
  disabledReason: string | null;
}) {
  const { t, lang } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const others = week.filter((d) => d.date !== date && !d.closed);
  const [days, setDays] = useState<string[]>([]);
  const [content, setContent] = useState(hasContent);
  const [photo, setPhoto] = useState(hasPhoto);
  const [done, setDone] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const toggle = (d: string) => setDays((xs) => (xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d]));
  const canCopy = days.length > 0 && ((content && hasContent) || (photo && hasPhoto));

  if (!open)
    return (
      <span className="flex items-center gap-2">
        <button
          type="button"
          className={btn("ghost", "sm")}
          disabled={!!disabledReason || others.length === 0}
          title={disabledReason ?? undefined}
          onClick={() => {
            setContent(hasContent);
            setPhoto(hasPhoto);
            setDays([]);
            setDone(null);
            setOpen(true);
          }}
        >
          <CopyPlus className="size-4" /> {t("menu.copyToDays")}
        </button>
        {done !== null && <span className="text-sm font-medium text-emerald-700">{t("menu.copyDone", { n: done })}</span>}
      </span>
    );

  return (
    <div className="w-full rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 ring-inset">
      <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{t("menu.copyDays")}</p>
      <div className="flex flex-wrap gap-1.5">
        {others.map((d) => {
          const on = days.includes(d.date);
          return (
            <button
              key={d.date}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(d.date)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition-colors first-letter:uppercase ${
                on ? "bg-brand text-white ring-brand" : "bg-card text-slate-700 ring-slate-200 hover:ring-brand-300"
              }`}
            >
              {formatDate(d.date, lang, { weekday: "short", day: "numeric" })}
            </button>
          );
        })}
        {others.length > 1 && (
          <button
            type="button"
            className="rounded-lg px-2 py-1.5 text-sm font-medium text-brand hover:underline"
            onClick={() => setDays(days.length === others.length ? [] : others.map((d) => d.date))}
          >
            {days.length === others.length ? "−" : "+"} {t("order.allWeek").toLowerCase()}
          </button>
        )}
      </div>
      <p className="mt-3 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{t("menu.copyWhat")}</p>
      <div className="flex flex-wrap gap-4 text-sm text-slate-700">
        <label className={`flex items-center gap-2 ${hasContent ? "" : "opacity-50"}`}>
          <input type="checkbox" className="size-4 accent-brand" checked={content && hasContent} disabled={!hasContent} onChange={(e) => setContent(e.target.checked)} />
          {t("menu.copyContent")}
        </label>
        <label className={`flex items-center gap-2 ${hasPhoto ? "" : "opacity-50"}`}>
          <input type="checkbox" className="size-4 accent-brand" checked={photo && hasPhoto} disabled={!hasPhoto} onChange={(e) => setPhoto(e.target.checked)} />
          {t("menu.copyPhoto")}
        </label>
      </div>
      <p className="mt-3 text-xs text-slate-500">{t("menu.copyOverwrite")}</p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className={btn("secondary", "sm")} onClick={() => setOpen(false)}>
          {t("emp.cancel")}
        </button>
        <button
          type="button"
          className={btn("primary", "sm")}
          disabled={!canCopy || pending}
          onClick={() =>
            start(async () => {
              const res = await copyMealToDays(date, option, days, { content: content && hasContent, photo: photo && hasPhoto });
              if (res.ok) {
                setOpen(false);
                setDone(res.count);
                router.refresh();
              }
            })
          }
        >
          {pending && <LoaderCircle className="size-4 animate-spin" />}
          {t("menu.copyApply")}
        </button>
      </div>
    </div>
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
