import { getCurrentUser } from "@/lib/auth";
import { isMonday } from "@/lib/dates";
import { getLang } from "@/lib/i18n/server";
import { getWeekSummary, weekWorkbook, xlsxResponse } from "@/lib/reports";

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me || (me.role !== "accounting" && me.role !== "caterer")) return new Response("Forbidden", { status: 403 });
  const week = new URL(req.url).searchParams.get("week") ?? "";
  if (!isMonday(week)) return new Response("Bad week", { status: 400 });
  const lang = await getLang();
  const wb = await weekWorkbook(await getWeekSummary(week), lang);
  return xlsxResponse(wb, `pranz-${week}.xlsx`);
}
