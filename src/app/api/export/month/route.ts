import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { getLang } from "@/lib/i18n/server";
import { getMonthReport, monthWorkbook, xlsxResponse } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import { MEAL_OPTIONS } from "@/lib/meals";

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me || me.role !== "accounting") return new Response("Forbidden", { status: 403 });
  const month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response("Bad month", { status: 400 });
  const settings = await getSettings();
  const hasPrices = MEAL_OPTIONS.some((o) => settings.prices[o] > 0);
  const wb = await monthWorkbook(await getMonthReport(month, settings), await getLang(), hasPrices);
  await logActivity({ action: "export.month", actor: me, details: { month }, ip: await clientIp() });
  return xlsxResponse(wb, `raport-pranz-${month}.xlsx`);
}
