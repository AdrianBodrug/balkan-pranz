"use client";
import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { logout } from "@/app/actions/session";
import { btn } from "@/components/ui";

/** Red "Ieșire" button that asks for confirmation before signing out. */
export function LogoutButton() {
  const { t } = useT();
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <>
      <button type="button" className={btn("destructive", "lg", "w-full")} onClick={() => setAsking(true)}>
        <LogOut className="size-5" /> {t("logout")}
      </button>
      <form ref={form} action={logout} className="hidden" />
      {asking && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center" onClick={() => !leaving && setAsking(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="logout-title" className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <LogOut className="size-6" />
            </div>
            <h2 id="logout-title" className="text-lg font-bold text-slate-900">{t("account.logoutTitle")}</h2>
            <p className="mt-1.5 text-sm text-slate-600">{t("account.logoutBody")}</p>
            <div className="mt-6 flex gap-2">
              <button type="button" autoFocus className={btn("secondary", "md", "flex-1")} disabled={leaving} onClick={() => setAsking(false)}>
                {t("emp.cancel")}
              </button>
              <button
                type="button"
                className={btn("destructive", "md", "flex-1")}
                disabled={leaving}
                onClick={() => {
                  setLeaving(true);
                  form.current?.requestSubmit();
                }}
              >
                {t("logout")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
