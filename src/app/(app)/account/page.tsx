import Link from "next/link";
import { ChevronRight, History, LogOut, Settings } from "lucide-react";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { db, schema } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import type { DictKey } from "@/lib/i18n";
import { logout } from "@/app/actions/session";
import { LangSwitch } from "@/components/lang-switch";
import { ThemeSwitch } from "@/components/theme-switch";
import { ReminderRow } from "@/components/reminders";
import { getTheme } from "@/lib/theme";
import { vapidPublicKey } from "@/lib/push";
import { btn, Card } from "@/components/ui";
import { DietNoteForm } from "./diet-note-form";
import { PasswordSection } from "./password-section";

export const metadata = { title: "Cont" };

/** A titled group of settings rows. */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</h2>
      <Card className="divide-y divide-slate-100 overflow-hidden">{children}</Card>
    </section>
  );
}

export default async function AccountPage() {
  const me = await requireUser();
  const { t } = await getT();
  const theme = await getTheme();
  const [info] = await db
    .select({ dietNote: schema.users.dietNote, label: schema.users.label, department: schema.users.department })
    .from(schema.users)
    .where(eq(schema.users.id, me.id));
  const name = `${me.firstName} ${me.lastName}`.trim();
  const initials = ((me.firstName[0] ?? "") + (me.lastName[0] ?? "")).toUpperCase();
  const about = [info?.label, info?.department].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="sr-only">{t("account.title")}</h1>

      {/* Profile */}
      <Card className="flex items-center gap-4 p-5">
        <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-bold text-white shadow-md shadow-brand/20">
          {initials}
        </div>
        <div className="min-w-0">
          <p className="truncate text-xl font-bold tracking-tight text-slate-900">{name}</p>
          {about && <p className="truncate text-sm font-medium text-slate-600">{about}</p>}
          <p className="mt-0.5 truncate text-sm text-slate-500">
            <span className="font-mono">{me.username}</span> · {t(`role.${me.role}` as DictKey)}
          </p>
        </div>
      </Card>

      <Group title={t("account.groupPrefs")}>
        <div className="flex items-center justify-between gap-4 p-4">
          <span className="text-sm font-medium text-slate-700">{t("account.language")}</span>
          <LangSwitch />
        </div>
        <div className="flex items-center justify-between gap-4 p-4">
          <span className="text-sm font-medium text-slate-700">{t("account.theme")}</span>
          <ThemeSwitch current={theme} />
        </div>
        {me.ordersMeals && <ReminderRow vapidKey={vapidPublicKey()} />}
      </Group>

      {me.ordersMeals && (
        <Group title={t("account.groupKitchen")}>
          <div className="p-4">
            <DietNoteForm initial={info?.dietNote ?? ""} />
          </div>
        </Group>
      )}

      {isStaff(me.role) && (
        <Group title={t("account.groupAdmin")}>
          {[
            { href: "/admin/settings", icon: Settings, label: t("nav.settings") },
            { href: "/admin/activity", icon: History, label: t("nav.activity") },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="flex items-center gap-3 p-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <l.icon className="size-5 text-slate-400" />
              <span className="flex-1">{l.label}</span>
              <ChevronRight className="size-4 text-slate-400" />
            </Link>
          ))}
        </Group>
      )}

      <Group title={t("account.groupSecurity")}>
        <PasswordSection />
      </Group>

      <form action={logout}>
        <button className={btn("secondary", "lg", "w-full")}>
          <LogOut className="size-5" /> {t("logout")}
        </button>
      </form>
    </div>
  );
}
