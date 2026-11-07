import type { Choice, MealOption } from "./db/schema";

export const MEAL_OPTIONS: MealOption[] = ["standard", "obisnuit", "dieta", "post"];
export const CHOICES: Choice[] = [...MEAL_OPTIONS, "absent"];

export function isChoice(v: unknown): v is Choice {
  return typeof v === "string" && (CHOICES as string[]).includes(v);
}
export function isMealOption(v: unknown): v is MealOption {
  return typeof v === "string" && (MEAL_OPTIONS as string[]).includes(v);
}

/** Short codes used in compact grids and exports. */
export const CHOICE_CODE: Record<Choice, string> = {
  standard: "S",
  obisnuit: "O",
  dieta: "D",
  post: "P",
  absent: "—",
};

/** Tailwind classes per option (kept as literal strings so Tailwind picks them up). */
export const OPTION_STYLE: Record<Choice, { dot: string; chip: string; tile: string }> = {
  standard: { dot: "bg-brand", chip: "bg-brand-50 text-brand-700 ring-brand-200", tile: "from-brand-50 to-sky-100 text-brand-600" },
  obisnuit: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 ring-amber-200", tile: "from-amber-50 to-orange-100 text-amber-600" },
  dieta: { dot: "bg-teal-500", chip: "bg-teal-50 text-teal-800 ring-teal-200", tile: "from-teal-50 to-emerald-100 text-teal-600" },
  post: { dot: "bg-lime-600", chip: "bg-lime-50 text-lime-800 ring-lime-200", tile: "from-lime-50 to-green-100 text-lime-700" },
  absent: { dot: "bg-slate-400", chip: "bg-slate-100 text-slate-600 ring-slate-200", tile: "from-slate-50 to-slate-100 text-slate-500" },
};
