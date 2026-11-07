import { Cake, Coffee, CookingPot, Leaf, Salad, Soup, UserX, UtensilsCrossed, Wheat, type LucideIcon } from "lucide-react";
import { optionStyle, type WeekOption } from "@/lib/meals";

const ICON: Record<string, LucideIcon> = {
  standard: CookingPot,
  obisnuit: Soup,
  dieta: Salad,
  post: Leaf,
  absent: UserX,
  bread: Wheat,
  coffee: Coffee,
};

/** Photo of the meal, or a soft coloured placeholder when no photo was uploaded. */
export function MealVisual({
  option,
  opt,
  imageId,
  className = "",
}: {
  option: string;
  opt?: WeekOption;
  imageId?: string | null;
  className?: string;
}) {
  if (imageId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/images/${imageId}`} alt="" loading="lazy" className={`object-cover ${className}`} />;
  }
  const Icon = ICON[option] ?? (opt?.kind === "extra" ? Cake : UtensilsCrossed);
  return (
    <div className={`flex items-center justify-center bg-gradient-to-br ${optionStyle(opt, option).tile} ${className}`}>
      <Icon className="size-9 opacity-80" strokeWidth={1.6} />
    </div>
  );
}

export function OptionDot({ option, opt, className = "" }: { option: string; opt?: WeekOption; className?: string }) {
  return <span className={`inline-block size-2.5 shrink-0 rounded-full ${optionStyle(opt, option).dot} ${className}`} />;
}
