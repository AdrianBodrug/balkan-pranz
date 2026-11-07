import { and, desc, gte, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { addDays, formatWeekRange, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { getWeekMenu } from "@/lib/data";
import { getWeekOptions } from "@/lib/week-options";
import { PageHeader } from "./ui";
import { WeekNav } from "./week-nav";
import { MenuEditor } from "./menu-editor";
import { WeekOptionsPanel } from "./week-options-panel";
import { TemplatesPanel } from "./templates-panel";
import { MenuTabs } from "./menu-tabs";
import { DefaultExtrasPanel } from "./default-extras-panel";
import { getDefaultExtras } from "@/lib/default-extras";

/** Shared by /admin/menu (accounting) and /catering/menu (caterer). */
export async function MenuPage({ base, weekParam }: { base: string; weekParam?: string }) {
  const { lang, t } = await getT();
  const week = weekParam && isMonday(weekParam) ? weekParam : addDays(mondayOf(todayLocal()), 7);
  // The coming weeks a template can be applied to, and which of them already have a menu.
  const upcomingWeeks = Array.from({ length: 8 }, (_, i) => addDays(mondayOf(todayLocal()), 7 * (i + 1)));
  const [menu, current, previous, templates, defaultExtras, upcomingMeals] = await Promise.all([
    getWeekMenu(week),
    getWeekOptions(week),
    getWeekOptions(addDays(week, -7)),
    db.select().from(schema.menuTemplates).orderBy(desc(schema.menuTemplates.createdAt)),
    getDefaultExtras(),
    db
      .select({ date: schema.meals.date })
      .from(schema.meals)
      .where(and(gte(schema.meals.date, upcomingWeeks[0]), lte(schema.meals.date, addDays(upcomingWeeks[upcomingWeeks.length - 1], 4)))),
  ]);
  const weeksWithMenu = new Set(upcomingMeals.map((m) => mondayOf(m.date)));
  const hasMenu = menu.some((d) => Object.keys(d.meals).length > 0);
  return (
    <div>
      <PageHeader title={t("menu.title")} subtitle={t("menu.hint")} actions={<WeekNav week={week} base={base} lang={lang} t={t} />} />
      <MenuTabs
        key={`tabs-${week}`}
        days={<MenuEditor key={week} menu={menu} options={current.options} />}
        options={
          <>
            <WeekOptionsPanel
              key={`opts-${week}`}
              week={week}
              options={current.options}
              customized={current.customized}
              canCopyPrev={previous.customized}
              defaultExtras={defaultExtras}
            />
            <DefaultExtrasPanel extras={defaultExtras} />
          </>
        }
        templates={
          <TemplatesPanel
            key={`tpl-${week}`}
            week={week}
            weekLabel={formatWeekRange(week, lang)}
            hasMenu={hasMenu}
            upcoming={upcomingWeeks.map((w) => ({ week: w, hasMenu: weeksWithMenu.has(w) }))}
            templates={templates.map((x) => ({ id: x.id, name: x.name, meals: x.data.meals.length }))}
          />
        }
      />
    </div>
  );
}
