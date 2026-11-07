import { CookingPot, Leaf, Salad, Soup, UserX, type LucideIcon } from "lucide-react";
import type { Choice } from "@/lib/db/schema";
import { OPTION_STYLE } from "@/lib/meals";

const ICON: Record<Choice, LucideIcon> = {
  standard: CookingPot,
  obisnuit: Soup,
  dieta: Salad,
  post: Leaf,
  absent: UserX,
};

/** Photo of the meal, or a soft branded placeholder when no photo was uploaded. */
export function MealVisual({ option, imageId, className = "" }: { option: Choice; imageId?: string | null; className?: string }) {
  if (imageId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/images/${imageId}`} alt="" loading="lazy" className={`object-cover ${className}`} />;
  }
  const Icon = ICON[option];
  return (
    <div className={`flex items-center justify-center bg-gradient-to-br ${OPTION_STYLE[option].tile} ${className}`}>
      <Icon className="size-9 opacity-80" strokeWidth={1.6} />
    </div>
  );
}

export function OptionDot({ option, className = "" }: { option: Choice; className?: string }) {
  return <span className={`inline-block size-2.5 shrink-0 rounded-full ${OPTION_STYLE[option].dot} ${className}`} />;
}
