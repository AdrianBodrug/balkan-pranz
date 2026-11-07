import { addDays, formatDate, formatDateTime, formatMonth, formatWeekRange } from "@/lib/dates";
import type { DictKey, Lang, T } from "@/lib/i18n";

type Details = Record<string, unknown> | null;
/** Option name: built-ins are translated; added options use the name stored with the entry. */
const optLabel = (t: T, o: unknown, labels?: unknown) =>
  o === null || o === undefined
    ? t("notFilled")
    : o === "absent"
      ? t("optShort.absent")
      : ["standard", "obisnuit", "dieta", "post"].includes(String(o))
        ? t(`opt.${o}` as DictKey)
        : ((labels as Record<string, string> | undefined)?.[String(o)] ?? "—");
const day = (d: unknown, lang: Lang) => formatDate(String(d), lang, { weekday: "short", day: "numeric", month: "short" });

function value(t: T, field: string, v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? t("emp.yes") : "—";
  if (field === "role") return t(`role.${v}` as DictKey);
  return String(v);
}

/** One readable line of detail for an activity entry. */
export function describe(action: string, d: Details, lang: Lang, t: T): string {
  if (!d) return "";
  switch (action) {
    case "auth.login_failed":
      return `${t("login.username")}: ${d.username}`;
    case "auth.locked": {
      const s = Number(d.lockSeconds);
      const time = s < 60 ? `${s} ${t("unit.s")}` : s < 3600 ? `${Math.round(s / 60)} ${t("unit.min")}` : `${Math.round(s / 360) / 10} ${t("unit.h")}`;
      return `${t("login.username")}: ${d.username} · ${t("act.lockedFor", { time })}`;
    }
    case "order.changed":
    case "order.override":
      return ((d.changes as { date: string; from: unknown; to: unknown }[]) ?? [])
        .map((c) => `${day(c.date, lang)}: ${optLabel(t, c.from, d.labels)} → ${optLabel(t, c.to, d.labels)}`)
        .join(" · ");
    case "order.imported":
      return t("act.imported", { week: formatWeekRange(String(d.week), lang), n: Number(d.count) });
    case "order.extra":
      return `${day(d.date, lang)}: ${d.on ? "+" : "−"} ${optLabel(t, d.key, d.labels)}${d.on && d.variantName ? ` (${d.variantName})` : ""}`;
    case "order.guest_added":
    case "order.guest_removed":
      return `${day(d.date, lang)} · ${d.name} · ${Number(d.quantity)} × ${optLabel(t, d.choice, d.labels)}`;
    case "menu.options":
      return `${formatWeekRange(String(d.weekStart), lang)} · ${t(`act.opt.${d.change}` as DictKey)}${
        d.name ? `: ${d.name}` : d.change === "restored" ? `: ${optLabel(t, d.key)}` : ""
      }`;
    case "menu.template_saved":
    case "menu.template_applied": {
      const weeks = Array.isArray(d.weeks) ? (d.weeks as string[]) : [String(d.weekStart)];
      return `${d.name} · ${weeks.map((w) => formatWeekRange(w, lang)).join(", ")} · ${t("tpl.meals", { n: Number(d.meals) })}`;
    }
    case "menu.default_extras":
      return `${t(`act.dx.${d.change}` as DictKey)}: ${d.name ?? ""}`;
    case "menu.template_deleted":
      return String(d.name ?? "");
    case "user.created":
      return `${d.username} · ${value(t, "role", d.role)}`;
    case "user.updated":
      return Object.entries((d.changed as Record<string, { from: unknown; to: unknown }>) ?? {})
        .map(([f, c]) => `${t(`act.f.${f}` as DictKey)}: ${value(t, f, c.from)} → ${value(t, f, c.to)}`)
        .join(" · ");
    case "user.credentials_sheet":
      return t("act.accounts", { n: Number(d.count) });
    case "menu.saved":
      return `${day(d.date, lang)} · ${optLabel(t, d.option)}${(d.dishes as string[])?.length ? `: ${(d.dishes as string[]).join(", ")}` : ""}`;
    case "menu.copied":
      return `${day(d.date, lang)} · ${optLabel(t, d.option)} → ${((d.to as string[]) ?? []).map((x) => day(x, lang)).join(", ")}`;
    case "menu.photo":
    case "menu.photo_removed":
      return `${day(d.date, lang)} · ${optLabel(t, d.option)}`;
    case "settings.deadline":
      return `${formatDate(addDays("2026-11-09", -Number(d.daysBefore)), lang, { weekday: "long" })}, ${d.time}`;
    case "settings.prices":
      return Object.entries((d.prices as Record<string, number>) ?? {})
        .map(([o, p]) => `${optLabel(t, o)}: ${p} MDL`)
        .join(" · ");
    case "settings.week_deadline":
      return `${formatWeekRange(String(d.weekStart), lang)} → ${d.deadline ? formatDateTime(String(d.deadline), lang) : t("act.removed")}`;
    case "settings.closed_day_added":
    case "settings.closed_day_removed":
      return `${formatDate(String(d.date), lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${d.label ? ` · ${d.label}` : ""}`;
    case "settings.order_email":
      return ((d.to as string[]) ?? []).join(", ") || "—";
    case "notify.reminders":
      return `${formatWeekRange(String(d.week), lang)} · ${t("act.reminders", { n: Number(d.people), m: Number(d.devices) })}`;
    case "notify.test":
      return t("act.reminders", { n: 1, m: Number(d.devices) });
    case "notify.orders_email":
      return `${formatWeekRange(String(d.week), lang)} → ${((d.to as string[]) ?? []).join(", ")}`;
    case "export.week":
      return formatWeekRange(String(d.week), lang);
    case "export.month":
      return formatMonth(String(d.month), lang);
    default:
      return "";
  }
}
