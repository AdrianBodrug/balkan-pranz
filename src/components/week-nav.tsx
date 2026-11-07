import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, formatWeekRange } from "@/lib/dates";
import type { Lang, T } from "@/lib/i18n";

export function WeekNav({
  week,
  base,
  lang,
  t,
  min,
  max,
  badge,
  extraQuery = "",
  full = false,
}: {
  week: string;
  base: string;
  lang: Lang;
  t: T;
  min?: string;
  max?: string;
  badge?: React.ReactNode;
  extraQuery?: string;
  /** Stretch across the container at every width (e.g. at the top of a sidebar). */
  full?: boolean;
}) {
  const prev = addDays(week, -7);
  const next = addDays(week, 7);
  const arrow = "flex size-10 items-center justify-center rounded-xl ring-1 ring-inset ring-slate-200 bg-card text-slate-600 hover:bg-slate-50";
  const disabled = "flex size-10 items-center justify-center rounded-xl text-slate-300 ring-1 ring-inset ring-slate-100";
  return (
    <div className="flex items-center gap-2">
      {min && prev < min ? (
        <span className={disabled}><ChevronLeft className="size-5" /></span>
      ) : (
        <Link href={`${base}?week=${prev}${extraQuery}`} className={arrow} aria-label={t("week.prev")} scroll={false}>
          <ChevronLeft className="size-5" />
        </Link>
      )}
      <div className={`min-w-0 flex-1 text-center ${full ? "" : "sm:flex-none sm:px-2"}`}>
        <div className="text-[15px] font-semibold text-slate-900">{formatWeekRange(week, lang)}</div>
        {badge && <div className="mt-0.5 text-xs">{badge}</div>}
      </div>
      {max && next > max ? (
        <span className={disabled}><ChevronRight className="size-5" /></span>
      ) : (
        <Link href={`${base}?week=${next}${extraQuery}`} className={arrow} aria-label={t("week.next")} scroll={false}>
          <ChevronRight className="size-5" />
        </Link>
      )}
    </div>
  );
}
