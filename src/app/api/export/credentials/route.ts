import ExcelJS from "exceljs";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { generatePassword, hashPassword } from "@/lib/passwords";
import { xlsxResponse } from "@/lib/reports";
import { todayLocal } from "@/lib/dates";
import { logActivity } from "@/lib/activity";
import { clientIp } from "@/lib/request";
import { clearAttemptsForUser } from "@/lib/login-limit";

/**
 * POST: generates fresh passwords for every active *employee* account that has never signed in
 * and returns them as an Excel sheet to print/hand out. Old passwords stop working.
 * Accounting and catering logins are never included — reset those one by one with the key icon.
 */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me || !isStaff(me.role)) return new Response("Forbidden", { status: 403 });
  // Same-origin check: this endpoint changes data.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return new Response("Forbidden", { status: 403 });

  const users = await db
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.active, true), eq(schema.users.role, "employee"), isNull(schema.users.lastLoginAt)))
    .orderBy(asc(schema.users.lastName), asc(schema.users.firstName));

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Conturi");
  const appUrl = new URL(req.url).origin;
  ws.addRow([`Prânz Balkan — ${appUrl}`]).font = { bold: true, size: 13 };
  ws.addRow([]);
  const h = ws.addRow(["Nume", "Utilizator", "Parolă"]);
  h.font = { bold: true };
  for (const u of users) {
    if (u.id === me.id) continue;
    const pw = generatePassword();
    await db
      .update(schema.users)
      .set({ passwordHash: await hashPassword(pw), mustChangePassword: true, tokenVersion: sql`${schema.users.tokenVersion} + 1` })
      .where(eq(schema.users.id, u.id));
    ws.addRow([`${u.lastName} ${u.firstName}`.trim(), u.username, pw]);
    await clearAttemptsForUser(u.username);
  }
  await logActivity({
    action: "user.credentials_sheet",
    actor: me,
    details: { count: users.filter((u) => u.id !== me.id).length },
    ip: await clientIp(),
  });
  ws.getColumn(1).width = 30;
  ws.getColumn(2).width = 28;
  ws.getColumn(3).width = 20;
  ws.getColumn(3).font = { name: "Consolas" };
  return xlsxResponse(wb, `conturi-pranz-${todayLocal()}.xlsx`);
}
