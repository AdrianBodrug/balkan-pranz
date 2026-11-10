import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";

export default async function SettingsPage() {
  await requireUser(STAFF_ROLES);
  redirect("/account?settings=open#staff-settings");
}
