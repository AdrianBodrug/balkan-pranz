import { redirect } from "next/navigation";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { Logo } from "@/components/logo";
import { LangSwitch } from "@/components/lang-switch";
import { LoginForm } from "./login-form";

export const metadata = { title: "Autentificare" };

export default async function LoginPage() {
  const me = await getCurrentUser();
  if (me) redirect(homeFor(me.role));
  const { t } = await getT();
  return (
    <main className="relative flex min-h-dvh flex-col bg-card">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50 to-card" />
      <div className="relative flex justify-end p-4">
        <LangSwitch />
      </div>
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 pb-16">
        <Logo className="mb-8 size-20 self-center" />
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">{t("login.title")}</h1>
        <p className="mt-1 mb-8 text-center text-slate-500">{t("login.subtitle")}</p>
        <LoginForm />
        <p className="mt-8 text-center text-sm text-slate-500">{t("login.help")}</p>
      </div>
    </main>
  );
}
