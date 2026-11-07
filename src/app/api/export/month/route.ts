import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { getLang } from "@/lib/i18n/server";
import { getMonthReport, monthWorkbook, xlsxResponse } from "@/lib/reports";
import { getSettings } from "@/lib/settings";

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me || !isStaff(me.role)) return new Response("Forbidden", { status: 403 });
  const month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response("Bad month", { status: 400 });
  const settings = await getSettings();
  const wb = await monthWorkbook(await getMonthReport(month, settings), await getLang());
  await logActivity({ action: "export.month", actor: me, details: { month }, ip: await clientIp() });
  return xlsxResponse(wb, `raport-pranz-${month}.xlsx`);
}
