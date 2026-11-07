import { asc } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { db, schema } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { EmployeesClient } from "./employees-client";

export const metadata = { title: "Angajați" };

export default async function EmployeesPage() {
  const me = await requireUser(STAFF_ROLES);
  const { t } = await getT();
  const users = await db
    .select({
      id: schema.users.id,
      username: schema.users.username,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      department: schema.users.department,
      label: schema.users.label,
      dietNote: schema.users.dietNote,
      role: schema.users.role,
      active: schema.users.active,
      ordersMeals: schema.users.ordersMeals,
      lastLoginAt: schema.users.lastLoginAt,
    })
    .from(schema.users)
    .orderBy(asc(schema.users.lastName), asc(schema.users.firstName));
  return (
    <div>
      <PageHeader title={t("emp.title")} subtitle={`${users.filter((u) => u.active).length} ${t("emp.active").toLowerCase()}`} />
      <EmployeesClient
        meId={me.id}
        meRole={me.role}
        users={users.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null }))}
      />
    </div>
  );
}
