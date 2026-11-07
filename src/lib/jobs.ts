import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { addDays, formatDate, formatDateTime, formatWeekRange, mondayOf, nowLocal, todayLocal, workDays } from "./dates";
import { getEaters, getOrders, getWeekMenu } from "./data";
import { getSettings, getWeekStatuses } from "./settings";
import { countColumns, dietNotesForWeek, getWeekSummary, weekWorkbook } from "./reports";
import { ABSENT, optionName } from "./meals";
import { isLang, makeT, type Lang } from "./i18n";
import { sendPush, pushConfigured } from "./push";
import { mailConfigured, sendMail } from "./mail";
import { logActivity } from "./activity";
import { ensureHolidays } from "./holidays";

const HOUR = 3600_000;

async function marker(key: string): Promise<{ deadline?: string; at?: string } | null> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, key));
  return (row?.value as { deadline?: string; at?: string }) ?? null;
}
async function setMarker(key: string, deadline: string) {
  const value = { deadline, at: new Date().toISOString() };
  await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

/** The weeks a job looks at: this week and the next two. */
function upcomingWeeks() {
  const w = mondayOf(todayLocal());
  return [w, addDays(w, 7), addDays(w, 14)];
}

function reminderMessage(weekStart: string, deadline: string, lang: string) {
  const l: Lang = isLang(lang) ? lang : "ro";
  const t = makeT(l);
  const next = weekStart > mondayOf(todayLocal());
  return {
    title: t("push.reminderTitle"),
    body: t(next ? "push.reminderNext" : "push.reminderThis", { week: formatWeekRange(weekStart, l), when: formatDateTime(deadline, l) }),
    url: `/order?week=${weekStart}`,
    tag: `reminder-${weekStart}`,
  };
}

function thanksMessage(weekStart: string | null, lang: string) {
  const l: Lang = isLang(lang) ? lang : "ro";
  const t = makeT(l);
  const next = !weekStart || weekStart > mondayOf(todayLocal());
  return { title: t("push.thanksTitle"), body: t(next ? "push.thanksNext" : "push.thanksThis"), url: "/order", tag: "thanks" };
}

/**
 * The notification this person would get right now, sent at once (the test button in Settings):
 * the reminder if the next open week still has empty days, otherwise a thank-you.
 */
export async function sendPreview(userId: number) {
  await ensureHolidays();
  const statuses = [...(await getWeekStatuses(upcomingWeeks())).values()];
  const week = statuses.find((s) => s.open) ?? null;
  let empty = 0;
  if (week) {
    const days = workDays(week.weekStart);
    const [orders, menu] = await Promise.all([getOrders(days[0], days[4], userId), getWeekMenu(week.weekStart)]);
    const mine = orders.get(userId) ?? {};
    empty = menu.filter((d) => !d.closed && !mine[d.date]).length;
  }
  const kind: "reminder" | "thanks" = week && empty > 0 ? "reminder" : "thanks";
  const devices = await sendPush([userId], (lang) =>
    kind === "reminder" ? reminderMessage(week!.weekStart, week!.deadline, lang) : thanksMessage(week?.weekStart ?? null, lang),
  );
  return { devices, kind, week: week?.weekStart ?? null };
}

/**
 * Reminds everyone with empty days, once per week, during the last ~day before the deadline.
 * Runs once a day (Vercel cron); a changed deadline counts as a new reminder.
 */
export async function runReminders(now = new Date()) {
  if (!pushConfigured()) return { skipped: "push-not-configured" as const };
  await ensureHolidays();
  const statuses = await getWeekStatuses(upcomingWeeks());
  const horizon = nowLocal(new Date(now.getTime() + 26 * HOUR));
  const out: { week: string; people: number; devices: number }[] = [];
  for (const s of statuses.values()) {
    if (!s.open || s.deadline > horizon) continue;
    const key = `sent:reminder:${s.weekStart}`;
    if ((await marker(key))?.deadline === s.deadline) continue;

    const days = workDays(s.weekStart);
    const [people, orders, menu] = await Promise.all([getEaters(), getOrders(days[0], days[4]), getWeekMenu(s.weekStart)]);
    const openDays = menu.filter((d) => !d.closed).map((d) => d.date);
    const missing = new Map<number, number>();
    for (const p of people) {
      const mine = orders.get(p.id) ?? {};
      const n = openDays.filter((d) => !mine[d]).length;
      if (n > 0) missing.set(p.id, n);
    }
    // Only people with at least one empty day get a reminder; everyone else is left alone.
    const devices = await sendPush([...missing.keys()], (lang) => reminderMessage(s.weekStart, s.deadline, lang));
    await setMarker(key, s.deadline);
    await logActivity({ action: "notify.reminders", actorLabel: "Sistem", details: { week: s.weekStart, people: missing.size, devices } });
    out.push({ week: s.weekStart, people: missing.size, devices });
  }
  return { sent: out };
}

/** Builds and sends the week's orders (summary in the email body + the Excel file). */
export async function sendOrderEmail(week: string, opts: { to?: string[]; lang?: Lang; actor?: { id: number; firstName: string; lastName: string } } = {}) {
  const settings = await getSettings();
  const to = opts.to ?? settings.orderEmailTo;
  const lang = opts.lang ?? settings.orderEmailLang;
  if (!to.length) throw new Error("no-recipients");
  if (!mailConfigured()) throw new Error("mail-not-configured");
  const t = makeT(lang);
  const s = await getWeekSummary(week);
  const opts2 = [...s.options.filter((o) => o.kind === "main"), ...s.options.filter((o) => o.kind === "extra")];
  const mains = opts2.filter((o) => o.kind === "main");
  const name = (key: string) => optionName(s.options.find((o) => o.key === key), key, lang, t);
  const range = formatWeekRange(week, lang);

  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const th = (x: string) => `<th style="padding:6px 10px;background:#043b94;color:#fff;font:600 13px sans-serif;text-align:center">${esc(x)}</th>`;
  const td = (x: string | number, bold = false) =>
    `<td style="padding:6px 10px;border:1px solid #cbd5e1;font:${bold ? 600 : 400} 13px sans-serif;text-align:center">${esc(String(x))}</td>`;
  const cols = countColumns(s, lang, t);
  const header = ["", ...cols.map((c) => c.label), t("admin.total"), t("optShort.absent")];
  const lines: string[] = [];
  const rows = s.days.map((d) => {
    const label = formatDate(d, lang, { weekday: "long", day: "numeric", month: "long" });
    if (s.closed[d]) {
      lines.push(`${label}: ${t("order.closedDay")}`);
      return `<tr>${td(label, true)}<td colspan="${header.length - 1}" style="padding:6px 10px;border:1px solid #cbd5e1;font:13px sans-serif;color:#64748b">${esc(t("order.closedDay"))}</td></tr>`;
    }
    const c = s.counts[d];
    const total = mains.reduce((a, o) => a + c[o.key], 0);
    lines.push(`${label}: ${cols.map((col) => `${col.label} ${col.count(d)}`).join(", ")} — ${t("admin.total")} ${total}`);
    return `<tr>${td(label, true)}${cols.map((col) => td(col.count(d))).join("")}${td(total, true)}${td(c[ABSENT])}</tr>`;
  });
  const sum = (key: string) => s.days.reduce((a, d) => a + (s.closed[d] ? 0 : s.counts[d][key]), 0);
  const grand = mains.reduce((a, o) => a + sum(o.key), 0);
  const notes = dietNotesForWeek(s);
  const dayShort = (d: string) => formatDate(d, lang, { weekday: "short" });
  const notesHtml = notes.length
    ? `<p style="margin-top:16px;font-weight:600">${esc(t("diet.title"))}</p><ul style="margin:4px 0;padding-left:18px">${notes
        .map((n) => `<li><b>${esc(n.name)}</b>: ${esc(n.note)} <span style="color:#64748b">(${esc(n.days.map(dayShort).join(", "))})</span></li>`)
        .join("")}</ul>`
    : "";
  const guestLine = (g: (typeof s.guests)[number]) => `${dayShort(g.date)} · ${g.name}: ${g.quantity} × ${name(g.choice)}${g.note ? ` (${g.note})` : ""}`;
  const guestsHtml = s.guests.length
    ? `<p style="margin-top:16px;font-weight:600">${esc(t("guest.title"))}</p><ul style="margin:4px 0;padding-left:18px">${s.guests.map((g) => `<li>${esc(guestLine(g))}</li>`).join("")}</ul>`
    : "";
  const guestsText = s.guests.length ? `\n${t("guest.title")}:\n${s.guests.map((g) => `- ${guestLine(g)}`).join("\n")}\n` : "";
  const notesText = notes.length ? `\n${t("diet.title")}:\n${notes.map((n) => `- ${n.name}: ${n.note} (${n.days.map(dayShort).join(", ")})`).join("\n")}\n` : "";
  const html = `<div style="font:14px sans-serif;color:#0f172a">
<p>${esc(t("mail.ordersIntro", { week: range }))}</p>
<table style="border-collapse:collapse;margin:12px 0"><tr>${header.map(th).join("")}</tr>${rows.join("")}
<tr>${td(t("admin.total"), true)}${cols.map((col) => td(s.days.reduce((a, d) => a + (s.closed[d] ? 0 : col.count(d)), 0), true)).join("")}${td(grand, true)}${td(sum(ABSENT), true)}</tr></table>
${guestsHtml}
${notesHtml}
<p>${esc(t("mail.ordersAttached"))}</p>
<p style="color:#64748b;font-size:12px">${esc(t("mail.ordersFooter"))}</p></div>`;
  const text = `${t("mail.ordersIntro", { week: range })}\n\n${lines.join("\n")}\n${guestsText}${notesText}\n${t("mail.ordersAttached")}\n`;

  const wb = await weekWorkbook(s, lang);
  const content = Buffer.from(await wb.xlsx.writeBuffer());
  await sendMail({
    to,
    subject: t("mail.ordersSubject", { week: range }),
    html,
    text,
    attachments: [{ filename: `pranz-${week}.xlsx`, content, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }],
  });
  // Remember it, so the automatic send doesn't repeat what was just sent by hand.
  await setMarker(`sent:orders:${week}`, (await getWeekStatuses([week], settings)).get(week)!.deadline);
  await logActivity({
    action: "notify.orders_email",
    actor: opts.actor,
    actorLabel: opts.actor ? undefined : "Sistem",
    details: { week, to, meals: grand },
  });
  return { to, meals: grand };
}

/** After the deadline, sends each week's orders once (only for deadlines in the last two days). */
export async function runOrderEmails(now = new Date()) {
  const settings = await getSettings();
  if (!settings.orderEmailTo.length) return { skipped: "no-recipients" as const };
  if (!mailConfigured()) return { skipped: "mail-not-configured" as const };
  const statuses = await getWeekStatuses(upcomingWeeks(), settings);
  const since = nowLocal(new Date(now.getTime() - 48 * HOUR));
  const out: { week: string; meals: number }[] = [];
  for (const s of statuses.values()) {
    if (s.open || s.deadline < since) continue;
    const key = `sent:orders:${s.weekStart}`;
    if ((await marker(key))?.deadline === s.deadline) continue;
    const r = await sendOrderEmail(s.weekStart);
    out.push({ week: s.weekStart, meals: r.meals });
  }
  return { sent: out };
}

/** When each week's orders were last emailed (for the settings page). */
export async function lastOrderEmails(weeks: string[]) {
  const rows = await db.select().from(schema.settings).where(inArray(schema.settings.key, weeks.map((w) => `sent:orders:${w}`)));
  return Object.fromEntries(rows.map((r) => [r.key.slice("sent:orders:".length), (r.value as { at?: string }).at ?? null]));
}
