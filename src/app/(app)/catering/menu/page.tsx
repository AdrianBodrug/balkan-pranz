import { requireUser } from "@/lib/auth";
import { MenuPage } from "@/components/menu-page";

export const metadata = { title: "Meniu" };

export default async function Page({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await requireUser(["caterer"]);
  return <MenuPage base="/catering/menu" weekParam={(await searchParams).week} />;
}
