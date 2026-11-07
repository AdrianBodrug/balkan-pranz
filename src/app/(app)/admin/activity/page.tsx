import { localeFor } from "@/lib/dates";
import Link from "next/link";
import { and, desc, ilike, like, lt, or, type SQL } from "drizzle-orm";
import { ChevronRight, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { db, schema } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { btn, Card, inputCls, PageHeader } from "@/components/ui";
import { describe } from "./describe";

export const metadata = { title: "Jurnal de activitate" };

const CATEGORIES = ["auth", "user", "order", "menu", "settings", "export", "notify"] as const;
const PAGE = 100;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string; before?: string }> }) {
  await requireUser(STAFF_ROLES);
  const { lang, t } = await getT();
  const sp = await searchParams;
  const cat = CATEGORIES.find((c) => c === sp.cat);
  const q = (sp.q ?? "").trim().slice(0, 60);
  const before = Number(sp.before) || 0;

  const where: SQL[] = [];
  if (cat) where.push(like(schema.activityLog.action, `${cat}.%`));
  if (q) where.push(or(ilike(schema.activityLog.actorName, `%${q}%`), ilike(schema.activityLog.targetName, `%${q}%`))!);
  if (before) where.push(lt(schema.activityLog.id, before));

  const rows = await db
    .select()
    .from(schema.activityLog)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(schema.activityLog.id))
    .limit(PAGE + 1);
  const more = rows.length > PAGE;
  const list = rows.slice(0, PAGE);

  const fmtDay = new Intl.DateTimeFormat(localeFor(lang), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Chisinau" });
  const fmtTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Europe/Chisinau" });
  const groups: { day: string; items: typeof list }[] = [];
  for (const r of list) {
    const day = fmtDay.format(r.at);
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1)!.items.push(r);
  }
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ cat, q: q || undefined, ...extra })) if (v !== undefined && v !== "") p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t("act.title")} subtitle={t("act.subtitle")} />
      <form className="grid gap-2 sm:grid-cols-[220px_minmax(0,1fr)_auto]" action="/admin/activity">
        <select name="cat" defaultValue={cat ?? ""} className={inputCls} aria-label={t("act.all")}>
          <option value="">{t("act.all")}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{t(`act.cat.${c}`)}</option>
          ))}
        </select>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <input name="q" defaultValue={q} placeholder={t("act.search")} className={`${inputCls} pl-10`} />
        </div>
        <button className={btn("primary", "md")}>{t("act.filter")}</button>
      </form>

      {groups.length === 0 && (
        <Card className="px-4 py-12 text-center text-sm text-slate-500">{t("act.empty")}</Card>
      )}
      {groups.map((g) => (
        <section key={g.day}>
          <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{g.day}</h2>
          <Card className="divide-y divide-slate-100">
            {g.items.map((r) => {
              const failed = r.action === "auth.login_failed" || r.action === "auth.locked";
              const detail = describe(r.action, r.details, lang, t);
              return (
                <div key={r.id} className="flex gap-3 px-4 py-3 text-sm">
                  <time className="w-16 shrink-0 pt-0.5 font-mono text-xs text-slate-400 tabular-nums">{fmtTime.format(r.at)}</time>
                  <div className="min-w-0 flex-1">
                    {r.actorName ? (
                      <p className="text-slate-800">
                        <span className="font-semibold">{r.actorName}</span>{" "}
                        <span className={failed ? "text-red-600" : "text-slate-600"}>{t(`act.a.${r.action}` as never)}</span>
                        {r.targetName && <span className="font-semibold"> {r.targetName}</span>}
                      </p>
                    ) : (
                      // Nobody signed in (failed logins): lead with what happened, then whose account.
                      <p className="text-slate-800">
                        <span className={`first-letter:uppercase inline-block ${failed ? "text-red-600" : "text-slate-600"}`}>{t(`act.a.${r.action}` as never)}</span>
                        {r.targetName && <span className="font-semibold"> · {r.targetName}</span>}
                      </p>
                    )}
                    {detail && <p className="mt-0.5 break-words text-slate-500">{detail}</p>}
                  </div>
                  {r.ip && <span className="hidden shrink-0 pt-0.5 font-mono text-xs text-slate-400 sm:block">{r.ip}</span>}
                </div>
              );
            })}
          </Card>
        </section>
      ))}

      <div className="flex justify-between">
        {before ? (
          <Link href={`/admin/activity${qs({})}`} className={btn("ghost", "md")}>{t("act.newest")}</Link>
        ) : (
          <span />
        )}
        {more && (
          <Link href={`/admin/activity${qs({ before: list.at(-1)!.id })}`} className={btn("secondary", "md")}>
            {t("act.older")} <ChevronRight className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
