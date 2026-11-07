import { redirect } from "next/navigation";
import { homeFor, requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { addDays, formatDate, formatDateTime, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getWeekStatuses } from "@/lib/settings";
import { getOrders, getWeekMenu } from "@/lib/data";
import { getWeekOptions } from "@/lib/week-options";
import { WeekNav } from "@/components/week-nav";
import { OrderWeek } from "./order-week";
import { ReminderPrompt } from "@/components/reminders";
import { vapidPublicKey } from "@/lib/push";

export const metadata = { title: "Prânzul meu" };

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const me = await requireUser(["employee", "accounting", "admin"]);
  if (!me.ordersMeals) redirect(homeFor(me.role));
  const { lang, t } = await getT();
  const thisWeek = mondayOf(todayLocal());
  const maxWeek = addDays(thisWeek, 21);

  const param = (await searchParams).week;
  let week: string;
  if (param && isMonday(param) && param <= maxWeek) {
    week = param;
  } else {
    // Default: the first week that is still open for choices, else next week.
    const candidates = [thisWeek, addDays(thisWeek, 7), addDays(thisWeek, 14)];
    const statuses = await getWeekStatuses(candidates);
    week = candidates.find((w) => statuses.get(w)!.open) ?? candidates[1];
  }

  const [status] = [...(await getWeekStatuses([week])).values()];
  const [menu, orders, lastWeek, { options }] = await Promise.all([
    getWeekMenu(week),
    getOrders(week, addDays(week, 4), me.id),
    getOrders(addDays(week, -7), addDays(week, -3), me.id),
    getWeekOptions(week),
  ]);
  const mine = orders.get(me.id) ?? {};
  const canRepeat = Object.keys(lastWeek.get(me.id) ?? {}).length > 0;

  const badge = status.open ? (
    <span className="font-medium text-emerald-700">{t("order.deadlineOpen", { when: formatDateTime(status.deadline, lang) })}</span>
  ) : (
    <span className="font-medium text-slate-500">{t("order.deadlineClosed")}</span>
  );
  // The narrow sidebar on wide screens gets a one-line version ("Până joi, 12 nov., 16:00").
  const shortDay = formatDate(status.deadline.slice(0, 10), lang, { weekday: "short", day: "numeric", month: "short" });
  // Mid-sentence, so Romanian and Russian weekdays start lower-case ("Până vin., 13 nov.").
  const shortWhen = `${lang === "en" ? shortDay : shortDay.charAt(0).toLowerCase() + shortDay.slice(1)}, ${status.deadline.slice(11, 16)}`;
  const shortBadge = status.open ? (
    <span className="font-medium whitespace-nowrap text-emerald-700">{t("order.deadlineShort", { when: shortWhen })}</span>
  ) : (
    <span className="font-medium text-slate-500">{t("order.deadlineClosed")}</span>
  );

  return (
    <div>
      <h1 className="sr-only">{t("order.title")}</h1>
      {/* Phones and tablets: the week picker on top. Wide screens: at the top of the summary column. */}
      <div className="mb-4 flex justify-center lg:hidden">
        <WeekNav week={week} base="/order" lang={lang} t={t} max={maxWeek} badge={badge} />
      </div>
      {status.open && <ReminderPrompt vapidKey={vapidPublicKey()} />}
      <OrderWeek
        key={week}
        week={week}
        userId={me.id}
        menu={menu}
        initial={mine}
        open={status.open}
        options={options}
        canRepeat={canRepeat}
        weekNav={<WeekNav week={week} base="/order" lang={lang} t={t} max={maxWeek} badge={shortBadge} full />}
      />
    </div>
  );
}
