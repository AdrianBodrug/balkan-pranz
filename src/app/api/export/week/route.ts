import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { isMonday } from "@/lib/dates";
import { getLang } from "@/lib/i18n/server";
import { getWeekSummary, weekWorkbook, xlsxResponse } from "@/lib/reports";

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me || (!isStaff(me.role) && me.role !== "caterer")) return new Response("Forbidden", { status: 403 });
  const week = new URL(req.url).searchParams.get("week") ?? "";
  if (!isMonday(week)) return new Response("Bad week", { status: 400 });
  const lang = await getLang();
  const wb = await weekWorkbook(await getWeekSummary(week), lang, me.role === "caterer" ? "catering" : "staff");
  await logActivity({ action: "export.week", actor: me, details: { week }, ip: await clientIp() });
  return xlsxResponse(wb, `pranz-${week}.xlsx`);
}
