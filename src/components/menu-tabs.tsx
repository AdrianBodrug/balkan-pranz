"use client";
import { useState, useTransition } from "react";
import { CalendarDays, LayoutTemplate, LoaderCircle, RotateCcw } from "lucide-react";
import { useT } from "@/lib/i18n/client";

import { resetOptions } from "@/app/actions/options";
import { btn } from "./ui";

type Tab = "days" | "templates";

export function MenuTabs({ days, templates, week, customized }: {
  days: React.ReactNode; templates: React.ReactNode; week: string; customized: boolean;
}) {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("days");
  const [resetting, startReset] = useTransition();
  const [resetError, setResetError] = useState(false);

  function resetWeek() {
    if (!confirm(t("wo.resetConfirm"))) return;
    startReset(async () => {
      setResetError(false);
      const result = await resetOptions(week, true);
      setResetError(!result.ok);
    });
  }

  const tabs: { key: Tab; label: string; icon: typeof CalendarDays }[] = [
    { key: "days", label: t("mtab.days"), icon: CalendarDays },
    { key: "templates", label: t("mtab.templates"), icon: LayoutTemplate },
  ];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 max-sm:w-full">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors sm:px-4 ${
                tab === key ? "bg-card text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="hidden size-4 sm:block" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
        {tab === "days" && customized && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {resetError && <p role="alert" className="text-sm text-red-700">{t("error")}</p>}
            <button type="button" className={btn("secondary", "sm")} disabled={resetting} onClick={resetWeek}>
              {resetting ? <LoaderCircle className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
              {t("wo.reset")}
            </button>
          </div>
        )}
      </div>
      {/* Keep both mounted to preserve unsaved input when switching tabs. */}
      <div hidden={tab !== "days"}>{days}</div>
      <div hidden={tab !== "templates"}>{templates}</div>
    </div>
  );
}
