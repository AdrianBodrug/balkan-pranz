"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { dismissPasswordPrompt } from "@/app/actions/session";
import { btn } from "./ui";

export function FirstLoginPrompt() {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [, start] = useTransition();
  if (!open) return null;
  const later = () => {
    setOpen(false);
    start(() => dismissPasswordPrompt());
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center">
      <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand">
          <KeyRound className="size-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">{t("account.firstLoginTitle")}</h2>
        <p className="mt-1.5 text-sm text-slate-600">{t("account.firstLoginBody")}</p>
        <div className="mt-6 flex gap-2">
          <button className={btn("secondary", "md", "flex-1")} onClick={later}>{t("account.later")}</button>
          <button
            className={btn("primary", "md", "flex-1")}
            onClick={() => {
              setOpen(false);
              start(() => dismissPasswordPrompt());
              router.push("/account#password");
            }}
          >
            {t("account.changeNow")}
          </button>
        </div>
      </div>
    </div>
  );
}
