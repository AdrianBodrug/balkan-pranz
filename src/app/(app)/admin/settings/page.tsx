import { asc, gte } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { db, schema } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { addDays, mondayOf, todayLocal } from "@/lib/dates";
import { getSettings } from "@/lib/settings";
import { ensureHolidays } from "@/lib/holidays";
import { mailConfigured } from "@/lib/mail";
import { lastOrderEmails } from "@/lib/jobs";
import { pushConfigured, pushRecipients } from "@/lib/push";
import { PageHeader } from "@/components/ui";
import { SettingsClient } from "./settings-client";

export const metadata = { title: "Setări" };

export default async function SettingsPage() {
  await requireUser(STAFF_ROLES);
  const { t } = await getT();
  const thisWeek = mondayOf(todayLocal());
  await ensureHolidays();
  const mailWeeks = [-7, 0, 7, 14].map((n) => addDays(thisWeek, n));
  const [settings, overrides, closed, sent, pushPeople] = await Promise.all([
    getSettings(),
    db.select().from(schema.weeks).where(gte(schema.weeks.weekStart, addDays(thisWeek, -7))).orderBy(asc(schema.weeks.weekStart)),
    db.select().from(schema.closedDays).where(gte(schema.closedDays.date, addDays(todayLocal(), -31))).orderBy(asc(schema.closedDays.date)),
    lastOrderEmails(mailWeeks),
    pushRecipients(),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("set.title")} />
      <SettingsClient
        settings={settings}
        overrides={overrides.filter((o) => o.deadline).map((o) => ({ weekStart: o.weekStart, deadline: o.deadline! }))}
        closed={closed}
        weeks={[0, 7, 14, 21, 28].map((n) => addDays(thisWeek, n))}
        push={{ configured: pushConfigured(), people: pushPeople }}
        mail={{ configured: mailConfigured(), weeks: mailWeeks, sent, defaultWeek: addDays(thisWeek, 7) }}
      />
    </div>
  );
}
