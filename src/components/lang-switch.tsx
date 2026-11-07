"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLanguage } from "@/app/actions/session";
import { useT } from "@/lib/i18n/client";
import { LANGS } from "@/lib/i18n";

export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={`inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold ${pending ? "opacity-60" : ""} ${className}`}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => start(async () => { await setLanguage(l); router.refresh(); })}
          className={`rounded-md px-2.5 py-1 uppercase transition-colors ${lang === l ? "bg-card text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
