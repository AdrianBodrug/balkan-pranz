"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ChevronDown, CopyPlus, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import type { MealOption } from "@/lib/db/schema";
import type { DayMenu, MealInfo } from "@/lib/data";
import { formatDate, mondayOf } from "@/lib/dates";
import { MEAL_ACCENTS, isBuiltin, isMealAccent, isOfferedOn, optionName, optionStyle, type WeekOption } from "@/lib/meals";
import { useT } from "@/lib/i18n/client";
import { copyMealToDays, removeMealImage, saveMeal, uploadMealImage, type MealInput } from "@/app/actions/menu";
import { MealVisual, OptionDot } from "./meal-visual";
import { btn, Card, inputCls, labelCls } from "./ui";
import { removeDayOption, updateOption } from "@/app/actions/options";
import { WeekOptionsPanel } from "./week-options-panel";

const textareaCls = inputCls.replace("h-11", "min-h-28 py-2.5 leading-relaxed");

function toInput(m?: MealInfo): MealInput {
  return {
    dishesRo: m?.dishes.map((d) => d.ro).join("\n") ?? "",
    dishesRu: m?.dishes.map((d) => d.ru).join("\n") ?? "",
    noteRo: m?.noteRo ?? "",
    noteRu: m?.noteRu ?? "",
  };
}

export function MenuEditor({ weekStart, menu, options, customized, canCopyPrev }: {
  weekStart: string; menu: DayMenu[]; options: WeekOption[]; customized: boolean; canCopyPrev: boolean;
}) {
  const { lang, t } = useT();
  const [expanded, setExpanded] = useState<string[]>(() => menu.slice(0, 1).map((d) => d.date));
  const [selectedDate, setSelectedDate] = useState(weekStart);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="space-y-3">
      {menu.map((day) => {
        const dayOptions = options.filter((o) => isOfferedOn(o, day.date));
        const filled = dayOptions.filter((o) => (day.meals[o.key]?.dishes.length ?? 0) > 0).length;
        const isOpen = expanded.includes(day.date);
        const panelId = `menu-day-${day.date}`;
        const dayLabel = formatDate(day.date, lang);
        return (
          <div key={day.date} className="rounded-2xl bg-slate-50 ring-1 ring-slate-200">
            <div className={`flex items-center gap-1.5 bg-card pr-2.5 sm:pr-4 ${isOpen ? "rounded-t-2xl" : "rounded-2xl"}`}>
              <button type="button" aria-expanded={isOpen} aria-controls={panelId}
                onClick={() => setExpanded((days) => isOpen ? days.filter((date) => date !== day.date) : [...days, day.date])}
                className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-2xl py-2 pl-3 text-left sm:gap-3 sm:pl-4">
                <span className="min-w-0 flex-1 font-semibold text-slate-900 first-letter:uppercase">{dayLabel}</span>
                {day.closed ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{t("menu.closedDay")}</span>
                ) : (
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${filled === dayOptions.length ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    {filled}/{dayOptions.length}
                  </span>
                )}
                <ChevronDown className={`size-5 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {!day.closed && (
                <button type="button" aria-haspopup="dialog" aria-label={`${t("wo.add")} · ${dayLabel}`}
                  className={btn("secondary", "sm", "min-h-10 shrink-0")}
                  onClick={() => {
                    setSelectedDate(day.date);
                    if (!isOpen) setExpanded((days) => [...days, day.date]);
                    dialog.current?.showModal();
                  }}
                >
                  <Plus className="size-4" /> {t("wo.add")}
                </button>
              )}
            </div>
            <div id={panelId} hidden={!isOpen}>
              <div className="grid gap-3 border-t border-slate-200 p-3 sm:p-4 lg:grid-cols-2">
                {dayOptions.map(({ key: opt }) => (
                  <MealForm key={`${opt}-${day.meals[opt]?.updatedAt ?? "new"}`} date={day.date} option={opt} day={day} week={menu} options={options} />
                ))}
              </div>
            </div>
          </div>
        );
      })}
      <WeekOptionsPanel week={weekStart} date={selectedDate} options={options} customized={customized} canCopyPrev={canCopyPrev} dialog={dialog} />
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
  const removeDialog = useRef<HTMLDialogElement>(null);
  const [removing, startRemove] = useTransition();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const opt = options.find((o) => o.key === option);
  const nameOf = (k: string) => optionName(options.find((o) => o.key === k), k, lang, t);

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
        {opt && <EditOption week={mondayOf(date)} option={opt} />}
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
            week={week.filter((d) => opt && isOfferedOn(opt, d.date))}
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
          <button type="button" className={btn("destructive", "sm")} disabled={saving || uploading || removing} onClick={() => {
            setRemoveError(null);
            removeDialog.current?.showModal();
          }}>
            <Trash2 className="size-4" /> {t("set.remove")}
          </button>
          <button type="button" className={btn("primary", "sm")} disabled={!dirty || saving} onClick={onSave}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            {t("menu.save")}
          </button>
        </div>
      </div>
      <dialog
        ref={removeDialog}
        aria-label={t("menu.removeTitle")}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-card p-5 text-slate-900 shadow-xl ring-1 ring-slate-200 backdrop:bg-black/40"
        onCancel={(e) => { if (removing) e.preventDefault(); }}
      >
        <h4 className="font-semibold">{t("menu.removeTitle")}</h4>
        <p className="mt-2 text-sm text-slate-600">{t("menu.removePrompt", { name: nameOf(option), date: formatDate(date, lang) })}</p>
        {removeError && <p role="alert" className="mt-2 text-sm text-red-700">{removeError}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={btn("secondary", "sm")} disabled={removing} onClick={() => removeDialog.current?.close()}>{t("emp.cancel")}</button>
          <button type="button" className={btn("destructive", "sm")} disabled={removing} onClick={() => startRemove(async () => {
            const result = await removeDayOption(date, option);
            if (result.ok) removeDialog.current?.close();
            else setRemoveError("error" in result && result.error === "lastMain" ? t("wo.lastMain") : t("error"));
          })}>
            {removing && <LoaderCircle className="size-4 animate-spin" />}
            {t("set.remove")}
          </button>
        </div>
      </dialog>
    </Card>
  );
}

function EditOption({ week, option }: { week: string; option: WeekOption }) {
  const { t, lang } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [accent, setAccent] = useState(option.accent ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const name = optionName(option, option.key, lang, t);

  return (
    <>
      <button type="button" className={btn("ghost", "sm", "size-9 shrink-0 px-0")}
        aria-label={t("wo.editOption", { name })} title={t("emp.edit")} aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.querySelector("form")?.reset();
          setAccent(option.accent ?? "");
          setError(null);
          dialog.current?.showModal();
        }}>
        <Pencil className="size-4" />
      </button>
      <dialog ref={dialog} aria-label={t("wo.editOption", { name })}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-card p-5 text-slate-900 shadow-xl ring-1 ring-slate-200 backdrop:bg-black/40"
        onCancel={(e) => { if (pending) e.preventDefault(); }}
      >
        <h4 className="font-semibold">{t("wo.editOption", { name })}</h4>
        <p className="mt-1 text-sm text-slate-500">{t("wo.editWeekHint")}</p>
        <form className="mt-4 space-y-3" onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          const form = new FormData(e.currentTarget);
          start(async () => {
            const result = await updateOption(week, option.key, {
              nameRo: String(form.get("nameRo") ?? ""),
              nameRu: String(form.get("nameRu") ?? ""),
              nameEn: String(form.get("nameEn") ?? ""),
              accent: accent || null,
            });
            if (result.ok) dialog.current?.close();
            else setError("error" in result && result.error === "nameRequired" ? t("wo.nameRequired") : t("error"));
          });
        }}>
          {(["Ro", "Ru", "En"] as const).map((language) => (
            <label key={language} className="block">
              <span className={labelCls}>{t(`wo.name${language}`)}</span>
              <input name={`name${language}`} className={inputCls} maxLength={40} defaultValue={option[`name${language}`] ?? ""}
                placeholder={isBuiltin(option.key) ? t(`opt.${option.key}`) : undefined} />
            </label>
          ))}
          <label className="block">
            <span className={labelCls}>{t("wo.accent")}</span>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={`size-4 shrink-0 rounded-full ${optionStyle({ ...option, accent }, option.key).dot}`} />
              <select className={inputCls} value={accent} onChange={(e) => setAccent(e.target.value)}>
                <option value="">{t("wo.accentDefault")}</option>
                {Object.keys(MEAL_ACCENTS).filter(isMealAccent).map((color) => (
                  <option key={color} value={color}>{t(`wo.accent.${color}`)}</option>
                ))}
              </select>
            </span>
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btn("secondary", "sm")} disabled={pending} onClick={() => dialog.current?.close()}>{t("emp.cancel")}</button>
            <button type="submit" className={btn("primary", "sm")} disabled={pending}>{t("menu.save")}</button>
          </div>
        </form>
      </dialog>
    </>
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
