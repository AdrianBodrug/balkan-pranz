"use client";
import { useEffect, useState } from "react";
import { ChevronDown, KeyRound } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { PasswordForm } from "./password-form";

/** "Schimbă parola" as one row that opens the form; opens by itself when the page is reached via #password. */
export function PasswordSection() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      if (location.hash === "#password") {
        setOpen(true);
        document.getElementById("password")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    queueMicrotask(check);
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  return (
    <div id="password" className="scroll-mt-6">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 p-4 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <KeyRound className="size-5 text-slate-400" />
        <span className="flex-1">{t("account.changePassword")}</span>
        <ChevronDown className={`size-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-slate-100 p-4">
          <PasswordForm />
        </div>
      )}
    </div>
  );
}
