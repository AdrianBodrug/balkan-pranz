/**
 * Meal options. Every week offers the four built-in options unless staff/catering customise it
 * (rename, remove, or add main courses and opt-in extras). See WeekOption.
 * Client-safe: no database access here.
 */
import type { Lang, T } from "./i18n";
import type { OptionVariant } from "./db/schema";
import { weekdayIndex } from "./dates";

export type { OptionVariant };

export type OptionKind = "main" | "extra";
export type WeekOption = {
  key: string;
  kind: OptionKind;
  nameRo: string | null;
  nameRu: string | null;
  nameEn: string | null;
  price: number | null;
  /** Extras only: types to choose from (bread → white / wholegrain / black). Empty or null = none. */
  variants?: OptionVariant[] | null;
  weekdays?: number[] | null;
  /** Colour slot for added options (0, 1, 2 …); built-ins have fixed colours. */
  colorIndex: number;
  accent?: string | null;
};

export function isOfferedOn(option: Pick<WeekOption, "weekdays">, date: string): boolean {
  return option.weekdays == null || option.weekdays.includes(weekdayIndex(date));
}

/** Name of an extra's type in this language, falling back to another language. */
export function variantName(v: OptionVariant | undefined, lang: Lang): string {
  if (!v) return "—";
  return ({ ro: v.nameRo, ru: v.nameRu, en: v.nameEn }[lang] || v.nameRo || v.nameRu || v.nameEn || "—") as string;
}

export const hasVariants = (o: Pick<WeekOption, "variants"> | undefined) => !!o?.variants?.length;

export const ABSENT = "absent";
export const BUILTIN_KEYS = ["standard", "obisnuit", "dieta", "post"] as const;
export type BuiltinKey = (typeof BUILTIN_KEYS)[number];
/** Kept for code that deals only with the four defaults (seed data, paper import, settings prices). */
export const MEAL_OPTIONS: BuiltinKey[] = [...BUILTIN_KEYS];
export const isBuiltin = (k: string): k is BuiltinKey => (BUILTIN_KEYS as readonly string[]).includes(k);

export function defaultWeekOptions(): WeekOption[] {
  return BUILTIN_KEYS.map((key) => ({ key, kind: "main", nameRo: null, nameRu: null, nameEn: null, price: null, colorIndex: 0 }));
}

/** Display name: the week's own name in this language, else another language, else the standard name. */
export function optionName(o: Pick<WeekOption, "key" | "nameRo" | "nameRu" | "nameEn"> | undefined, key: string, lang: Lang, t: T): string {
  if (key === ABSENT) return t("optShort.absent");
  const own = o ? { ro: o.nameRo, ru: o.nameRu, en: o.nameEn }[lang] : null;
  if (own) return own;
  if (isBuiltin(key)) return t(`opt.${key}`);
  return o?.nameRo || o?.nameRu || o?.nameEn || "—";
}

/**
 * dot: small swatch · chip: pale tint + text · tile: placeholder gradient ·
 * solid: strong fill (selected day; dark mode pins the usual -600 colour, since the theme lightens -600 there) ·
 * pale: shared colour for the selected day text and badge background · tick: selected badge initial · badge: dark badge with a pale initial · ring: outline of a selected card, same colour as solid.
 */
export type OptionStyle = { dot: string; chip: string; tile: string; solid: string; pale: string; tick: string; badge: string; ring: string };
const BUILTIN_STYLE: Record<BuiltinKey | "absent", OptionStyle> = {
  standard: {
    dot: "bg-brand dark:bg-[#78a5f0]",
    chip: "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-[#222d42] dark:text-[#c3d7fa] dark:ring-[#425f91]",
    tile: "from-brand-50 to-sky-100 text-brand-600 dark:from-[#222d42] dark:to-[#2c3e5c] dark:text-[#9bbbf4]",
    solid: "bg-brand dark:bg-[#245bb2]",
    pale: "[--meal-pale:var(--color-brand-50)] dark:[--meal-pale:#eef3fb]",
    tick: "text-brand-600 dark:text-[#17458e]",
    badge: "bg-[#073b88] text-[#eef3fb] dark:bg-[#245bb2]",
    ring: "ring-brand dark:ring-[#78a5f0]",
  },
  obisnuit: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 ring-amber-200", tile: "from-amber-50 to-orange-100 text-amber-600", solid: "bg-amber-500 dark:bg-[#d97706]", pale: "[--meal-pale:var(--color-amber-50)]", tick: "text-amber-600", badge: "bg-[#92400e] text-[#fffbeb]", ring: "ring-amber-500 dark:ring-[#d97706]" },
  dieta: { dot: "bg-teal-500", chip: "bg-teal-50 text-teal-800 ring-teal-200", tile: "from-teal-50 to-emerald-100 text-teal-600", solid: "bg-teal-600 dark:bg-[#0d9488]", pale: "[--meal-pale:var(--color-teal-50)]", tick: "text-teal-700", badge: "bg-[#115e59] text-[#f0fdfa]", ring: "ring-teal-600 dark:ring-[#0d9488]" },
  post: { dot: "bg-lime-600", chip: "bg-lime-50 text-lime-800 ring-lime-200", tile: "from-lime-50 to-green-100 text-lime-700", solid: "bg-lime-600 dark:bg-[#65a30d]", pale: "[--meal-pale:var(--color-lime-50)]", tick: "text-lime-700", badge: "bg-[#3f6212] text-[#f7fee7]", ring: "ring-lime-600 dark:ring-[#65a30d]" },
  absent: { dot: "bg-slate-400", chip: "bg-slate-100 text-slate-600 ring-slate-200", tile: "from-slate-50 to-slate-100 text-slate-500", solid: "bg-slate-500 dark:bg-[#55514b]", pale: "[--meal-pale:var(--color-slate-100)] dark:[--meal-pale:#ebe7e0]", tick: "text-slate-600 dark:text-[#55514b]", badge: "bg-[#475569] text-[#f1f5f9] dark:bg-[#55514b] dark:text-[#ebe7e0]", ring: "ring-slate-500 dark:ring-[#55514b]" },
};
// Literal class names so Tailwind generates them.
const EXTRA_STYLES: OptionStyle[] = [
  { dot: "bg-violet-500", chip: "bg-violet-50 text-violet-800 ring-violet-200", tile: "from-violet-50 to-purple-100 text-violet-600", solid: "bg-violet-600 dark:bg-[#7c3aed]", pale: "[--meal-pale:var(--color-violet-50)]", tick: "text-violet-700", badge: "bg-[#5b21b6] text-[#f5f3ff]", ring: "ring-violet-600 dark:ring-[#7c3aed]" },
  { dot: "bg-rose-500", chip: "bg-rose-50 text-rose-800 ring-rose-200", tile: "from-rose-50 to-pink-100 text-rose-600", solid: "bg-rose-500", pale: "[--meal-pale:var(--color-rose-50)]", tick: "text-rose-600", badge: "bg-[#9f1239] text-[#fff1f2]", ring: "ring-rose-500" },
  { dot: "bg-cyan-500", chip: "bg-cyan-50 text-cyan-800 ring-cyan-200", tile: "from-cyan-50 to-sky-100 text-cyan-600", solid: "bg-cyan-600 dark:bg-[#0891b2]", pale: "[--meal-pale:var(--color-cyan-50)]", tick: "text-cyan-700", badge: "bg-[#155e75] text-[#ecfeff]", ring: "ring-cyan-600 dark:ring-[#0891b2]" },
  { dot: "bg-orange-500", chip: "bg-orange-50 text-orange-800 ring-orange-200", tile: "from-orange-50 to-amber-100 text-orange-600", solid: "bg-orange-500", pale: "[--meal-pale:var(--color-orange-50)]", tick: "text-orange-600", badge: "bg-[#9a3412] text-[#fff7ed]", ring: "ring-orange-500" },
  { dot: "bg-fuchsia-500", chip: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200", tile: "from-fuchsia-50 to-pink-100 text-fuchsia-600", solid: "bg-fuchsia-600 dark:bg-[#c026d3]", pale: "[--meal-pale:var(--color-fuchsia-50)]", tick: "text-fuchsia-700", badge: "bg-[#86198f] text-[#fdf4ff]", ring: "ring-fuchsia-600 dark:ring-[#c026d3]" },
];

export const MEAL_ACCENTS = {
  blue: BUILTIN_STYLE.standard,
  amber: BUILTIN_STYLE.obisnuit,
  teal: BUILTIN_STYLE.dieta,
  lime: BUILTIN_STYLE.post,
  violet: EXTRA_STYLES[0],
  rose: EXTRA_STYLES[1],
  cyan: EXTRA_STYLES[2],
  orange: EXTRA_STYLES[3],
  fuchsia: EXTRA_STYLES[4],
} as const;

export type MealAccent = keyof typeof MEAL_ACCENTS;
export function isMealAccent(value: unknown): value is MealAccent {
  return typeof value === "string" && Object.hasOwn(MEAL_ACCENTS, value);
}

export function optionStyle(o: Pick<WeekOption, "key" | "colorIndex" | "accent"> | undefined, key: string): OptionStyle {
  if (o && isMealAccent(o.accent)) return MEAL_ACCENTS[o.accent];
  if (key === ABSENT || isBuiltin(key)) return BUILTIN_STYLE[key as BuiltinKey | "absent"];
  return EXTRA_STYLES[(o?.colorIndex ?? 0) % EXTRA_STYLES.length];
}

/** Short code for compact grids: S/O/D/P for built-ins, initials for added options. */
export function optionCode(o: WeekOption | undefined, key: string, lang: Lang, t: T): string {
  const fixed: Record<string, string> = { standard: "S", obisnuit: "O", dieta: "D", post: "P", absent: "—" };
  if (fixed[key] && !(o && (o.nameRo || o.nameRu || o.nameEn))) return fixed[key];
  const words = optionName(o, key, lang, t).split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2) ?? "?").toUpperCase();
}

/** Lookup helpers for a week's list. */
export function indexOptions(list: WeekOption[]) {
  const byKey = new Map(list.map((o) => [o.key, o]));
  return {
    list,
    byKey,
    mains: list.filter((o) => o.kind === "main"),
    extras: list.filter((o) => o.kind === "extra"),
  };
}
