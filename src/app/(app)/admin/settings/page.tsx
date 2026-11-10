import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { STAFF_ROLES } from "@/lib/roles";
import { StaffSettings } from "./staff-settings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("nav.settings") };
}

export default async function SettingsPage() {
  const me = await requireUser(STAFF_ROLES);
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.settings")} />
      <StaffSettings canEditEmailCopy={me.role === "admin"} />
    </div>
  );
}
