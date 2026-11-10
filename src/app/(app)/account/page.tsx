import { ChevronDown, Settings, Utensils } from "lucide-react";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { db, schema } from "@/lib/db";
import { departmentName } from "@/lib/departments";
import { getT } from "@/lib/i18n/server";
import type { DictKey } from "@/lib/i18n";
import { LangSwitch } from "@/components/lang-switch";
import { ThemeSwitch } from "@/components/theme-switch";
import { ReminderRow } from "@/components/reminders";
import { getTheme } from "@/lib/theme";
import { vapidPublicKey } from "@/lib/push";
import { Card } from "@/components/ui";
import { DietNoteForm } from "./diet-note-form";
import { PasswordSection } from "./password-section";
import { LogoutButton } from "./logout-button";
import { StaffSettings } from "./staff-settings";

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

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ settings?: string }> }) {
  const me = await requireUser();
  const { t } = await getT();
  const theme = await getTheme();
  const [info] = await db
    .select({ dietNote: schema.users.dietNote, dietRestrictions: schema.users.dietRestrictions, department: schema.users.department })
    .from(schema.users)
    .where(eq(schema.users.id, me.id));
  const name = `${me.firstName} ${me.lastName}`.trim();
  const initials = ((me.firstName[0] ?? "") + (me.lastName[0] ?? "")).toUpperCase();
  const about = info?.department ? departmentName(info.department, t) : null;
  const staff = isStaff(me.role);
  const settingsOpen = staff && (await searchParams).settings === "open";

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
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <Utensils className="size-5 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="flex-1">{t("diet.label")}</span>
              <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-slate-100 p-4">
              <DietNoteForm initial={info?.dietRestrictions ?? []} legacyNote={info?.dietNote ?? null} />
            </div>
          </details>
        </Group>
      )}

      {staff && (
        <Group title={t("account.groupAdmin")}>
          <details id="staff-settings" open={settingsOpen} className="group scroll-mt-20">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <Settings className="size-5 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="flex-1">{t("nav.settings")}</span>
              <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-slate-100 bg-surface p-3 sm:p-4">
              <StaffSettings canEditEmailCopy={me.role === "admin"} />
            </div>
          </details>
        </Group>
      )}

      <Group title={t("account.groupSecurity")}>
        <PasswordSection />
      </Group>

      <LogoutButton />
    </div>
  );
}
