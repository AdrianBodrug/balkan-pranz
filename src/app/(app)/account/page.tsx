import Link from "next/link";
import { History, LogOut, Settings } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { getT } from "@/lib/i18n/server";
import { logout } from "@/app/actions/session";
import { LangSwitch } from "@/components/lang-switch";
import { ThemeSwitch } from "@/components/theme-switch";
import { getTheme } from "@/lib/theme";
import { btn, Card, PageHeader } from "@/components/ui";
import type { DictKey } from "@/lib/i18n";
import { PasswordForm } from "./password-form";
import { DietNoteForm } from "./diet-note-form";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ReminderRow } from "@/components/reminders";
import { vapidPublicKey } from "@/lib/push";

export const metadata = { title: "Cont" };

export default async function AccountPage() {
  const me = await requireUser();
  const { t } = await getT();
  const theme = await getTheme();
  const [{ dietNote } = { dietNote: null }] = me.ordersMeals
    ? await db.select({ dietNote: schema.users.dietNote }).from(schema.users).where(eq(schema.users.id, me.id))
    : [];
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={t("account.title")} />
      <Card className="divide-y divide-slate-100">
        <div className="flex items-center gap-4 p-4">
          <div className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-base font-bold text-brand-700">
            {(me.firstName[0] ?? "") + (me.lastName[0] ?? "")}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{`${me.firstName} ${me.lastName}`.trim()}</p>
            <p className="text-sm text-slate-500">
              {t("account.username")}: <span className="font-mono text-slate-700">{me.username}</span> · {t(`role.${me.role}` as DictKey)}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between p-4">
          <span className="text-sm font-medium text-slate-700">{t("account.language")}</span>
          <LangSwitch />
        </div>
        <div className="flex items-center justify-between gap-4 p-4">
          <span className="text-sm font-medium text-slate-700">{t("account.theme")}</span>
          <ThemeSwitch current={theme} />
        </div>
        {me.ordersMeals && <ReminderRow vapidKey={vapidPublicKey()} />}
        {me.ordersMeals && (
          <div className="p-4">
            <DietNoteForm initial={dietNote ?? ""} />
          </div>
        )}
        {isStaff(me.role) && (
          <Link href="/admin/settings" className="flex items-center gap-3 p-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Settings className="size-5 text-slate-400" /> {t("nav.settings")}
          </Link>
        )}
        {isStaff(me.role) && (
          <Link href="/admin/activity" className="flex items-center gap-3 p-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <History className="size-5 text-slate-400" /> {t("nav.activity")}
          </Link>
        )}
      </Card>
      <Card className="p-4 sm:p-5" >
        <h2 id="password" className="mb-4 scroll-mt-24 font-semibold text-slate-900">{t("account.changePassword")}</h2>
        <PasswordForm />
      </Card>
      <form action={logout}>
        <button className={btn("secondary", "lg", "w-full")}>
          <LogOut className="size-5" /> {t("logout")}
        </button>
      </form>
    </div>
  );
}
