"use client";
import { useState } from "react";
import { CalendarDays, LayoutTemplate, SlidersHorizontal } from "lucide-react";
import { useT } from "@/lib/i18n/client";

type Tab = "days" | "options" | "templates";

/**
 * The menu page in three tabs, so the day-by-day menu (the everyday job) comes first and the
 * week's options/extras and the templates are one tap away instead of above it.
 */
export function MenuTabs({ days, options, templates }: { days: React.ReactNode; options: React.ReactNode; templates: React.ReactNode }) {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("days");
  const tabs: { key: Tab; label: string; icon: typeof CalendarDays }[] = [
    { key: "days", label: t("mtab.days"), icon: CalendarDays },
    { key: "options", label: t("mtab.options"), icon: SlidersHorizontal },
    { key: "templates", label: t("mtab.templates"), icon: LayoutTemplate },
  ];
  return (
    <div>
      <div role="tablist" className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-grid sm:w-auto">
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
      {/* All three stay mounted so unsaved typing in one tab survives a look at another. */}
      <div hidden={tab !== "days"}>{days}</div>
      <div hidden={tab !== "options"}>{options}</div>
      <div hidden={tab !== "templates"}>{templates}</div>
    </div>
  );
}
