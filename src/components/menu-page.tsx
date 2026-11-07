import { addDays, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { getWeekMenu } from "@/lib/data";
import { PageHeader } from "./ui";
import { WeekNav } from "./week-nav";
import { MenuEditor } from "./menu-editor";

/** Shared by /admin/menu (accounting) and /catering/menu (caterer). */
export async function MenuPage({ base, weekParam }: { base: string; weekParam?: string }) {
  const { lang, t } = await getT();
  const week = weekParam && isMonday(weekParam) ? weekParam : addDays(mondayOf(todayLocal()), 7);
  const menu = await getWeekMenu(week);
  return (
    <div>
      <PageHeader title={t("menu.title")} subtitle={t("menu.hint")} actions={<WeekNav week={week} base={base} lang={lang} t={t} />} />
      <MenuEditor key={week} menu={menu} />
    </div>
  );
}
