import { redirect } from "next/navigation";
import { homeFor, requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { addDays, formatDateTime, isMonday, mondayOf, todayLocal } from "@/lib/dates";
import { getWeekStatuses } from "@/lib/settings";
import { getOrders, getWeekMenu } from "@/lib/data";
import { getWeekOptions } from "@/lib/week-options";
import { WeekNav } from "@/components/week-nav";
import { OrderWeek } from "./order-week";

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
  const [menu, orders, { options }] = await Promise.all([
    getWeekMenu(week),
    getOrders(week, addDays(week, 4), me.id),
    getWeekOptions(week),
  ]);
  const mine = orders.get(me.id) ?? {};

  const badge = status.open ? (
    <span className="font-medium text-emerald-700">{t("order.deadlineOpen", { when: formatDateTime(status.deadline, lang) })}</span>
  ) : (
    <span className="font-medium text-slate-500">{t("order.deadlineClosed")}</span>
  );

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">{t("order.title")}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {me.firstName}
          </h1>
        </div>
        <WeekNav week={week} base="/order" lang={lang} t={t} max={maxWeek} badge={badge} />
      </div>
      <OrderWeek key={week} week={week} menu={menu} initial={mine} open={status.open} options={options} />
    </div>
  );
}
