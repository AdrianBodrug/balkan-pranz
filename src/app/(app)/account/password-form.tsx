"use client";
import { useActionState, useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";
import { changePassword } from "@/app/actions/session";
import { useT } from "@/lib/i18n/client";
import type { DictKey } from "@/lib/i18n";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwords-shared";
import { btn, inputCls, labelCls } from "@/components/ui";

export function PasswordForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(changePassword, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      {(["current", "next", "confirm"] as const).map((f) => (
        <div key={f}>
          <label htmlFor={f} className={labelCls}>
            {t(f === "current" ? "account.currentPassword" : f === "next" ? "account.newPassword" : "account.confirmPassword")}
          </label>
          <input
            id={f}
            name={f}
            type="password"
            className={inputCls}
            autoComplete={f === "current" ? "current-password" : "new-password"}
            minLength={f === "current" ? undefined : MIN_PASSWORD_LENGTH}
            required
          />
        </div>
      ))}
      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {t(state.error as DictKey, { n: MIN_PASSWORD_LENGTH })}
        </p>
      )}
      {state?.ok && <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">{t("account.passwordChanged")}</p>}
      <div className="flex justify-end pt-1">
        <button disabled={pending} className={btn("primary", "md", "w-full sm:w-auto")}>
          {pending && <LoaderCircle className="size-4 animate-spin" />}
          {t("account.save")}
        </button>
      </div>
    </form>
  );
}
