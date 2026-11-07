import { addDays, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { getWeekMenu } from "@/lib/data";
import { getWeekOptions } from "@/lib/week-options";
import { PageHeader } from "./ui";
import { WeekNav } from "./week-nav";
import { MenuEditor } from "./menu-editor";
import { WeekOptionsPanel } from "./week-options-panel";

/** Shared by /admin/menu (accounting) and /catering/menu (caterer). */
export async function MenuPage({ base, weekParam }: { base: string; weekParam?: string }) {
  const { lang, t } = await getT();
  const week = weekParam && isMonday(weekParam) ? weekParam : addDays(mondayOf(todayLocal()), 7);
  const [menu, current, previous] = await Promise.all([getWeekMenu(week), getWeekOptions(week), getWeekOptions(addDays(week, -7))]);
  return (
    <div>
      <PageHeader title={t("menu.title")} subtitle={t("menu.hint")} actions={<WeekNav week={week} base={base} lang={lang} t={t} />} />
      <WeekOptionsPanel key={`opts-${week}`} week={week} options={current.options} customized={current.customized} canCopyPrev={previous.customized} />
      <MenuEditor key={week} menu={menu} options={current.options} />
    </div>
  );
}
