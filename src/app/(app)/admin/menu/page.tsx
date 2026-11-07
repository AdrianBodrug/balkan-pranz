import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { MenuPage } from "@/components/menu-page";

export const metadata = { title: "Meniu" };

export default async function Page({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await requireUser(STAFF_ROLES);
  return <MenuPage base="/admin/menu" weekParam={(await searchParams).week} />;
}
