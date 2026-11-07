"use client";
import { useActionState, useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { login } from "@/app/actions/session";
import { useT } from "@/lib/i18n/client";
import type { DictKey } from "@/lib/i18n";
import { btn, inputCls, labelCls } from "@/components/ui";

export function LoginForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(login, undefined);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="username" className={labelCls}>{t("login.username")}</label>
        <input
          id="username"
          name="username"
          className={inputCls}
          placeholder={t("login.usernameHint")}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </div>
      <div>
        <label htmlFor="password" className={labelCls}>{t("login.password")}</label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            className={`${inputCls} pr-12`}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-400 hover:text-slate-600"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {t(state.error as DictKey)}
        </p>
      )}
      <button type="submit" disabled={pending} className={btn("primary", "lg", "w-full")}>
        {pending && <LoaderCircle className="size-5 animate-spin" />}
        {t("login.submit")}
      </button>
    </form>
  );
}
