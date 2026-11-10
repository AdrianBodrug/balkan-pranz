"use client";
import { ICON_VERSION } from "@/lib/icon-version";
import { useEffect, useState } from "react";
import { Share, SquarePlus, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { btn } from "./ui";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "pranz.install.dismissed";
const SNOOZE_DAYS = 14;

function snoozed() {
  try {
    const v = Number(localStorage.getItem(KEY) ?? 0);
    return Date.now() - v < SNOOZE_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

export function InstallPrompt() {
  const { t } = useT();
  const [mode, setMode] = useState<"android" | "ios" | null>(null);
  const [evt, setEvt] = useState<BIPEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone || snoozed()) return;

    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) {
      const timer = setTimeout(() => setMode("ios"), 1200);
      return () => clearTimeout(timer);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
      setMode("android");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!mode) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
    setMode(null);
  };
  const [before, after] = t("install.iosSteps").split("{share}");

  return (
    <div className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md lg:bottom-6">
      <div className="flex gap-3 rounded-2xl bg-card p-4 shadow-xl ring-1 ring-slate-200">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/icons/light-192.png?v=${ICON_VERSION}`} alt="" className="size-12 shrink-0 rounded-xl dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/icons/dark-192.png?v=${ICON_VERSION}`} alt="" className="hidden size-12 shrink-0 rounded-xl dark:block" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{t("install.title")}</p>
          {mode === "ios" ? (
            <p className="mt-1 text-sm text-slate-600">
              {before}
              <Share className="mx-0.5 inline size-4 -translate-y-0.5 text-brand" aria-label="Share" />
              {after}
              <SquarePlus className="ml-1 inline size-4 -translate-y-0.5 text-brand" aria-hidden />
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-600">{t("install.android")}</p>
              <button
                className={btn("primary", "sm", "mt-3")}
                onClick={async () => {
                  await evt?.prompt();
                  await evt?.userChoice;
                  setMode(null);
                }}
              >
                {t("install.button")}
              </button>
            </>
          )}
        </div>
        <button onClick={dismiss} className="-m-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label={t("install.dismiss")}>
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
