"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Settings,
  History,
  UserRound,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/db/schema";
import { isStaff } from "@/lib/roles";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { logout } from "@/app/actions/session";
import { Logo } from "./logo";
import { NavLink } from "./ui";

type Item = { href: string; label: DictKey; icon: LucideIcon; exact?: boolean };

const STAFF_NAV: Item[] = [
  { href: "/admin", label: "nav.overview", icon: LayoutDashboard, exact: true },
  { href: "/order", label: "nav.order", icon: UtensilsCrossed },
  { href: "/admin/menu", label: "nav.menu", icon: ChefHat },
  { href: "/admin/employees", label: "nav.employees", icon: Users },
  { href: "/admin/reports", label: "nav.reports", icon: BarChart3 },
];

const NAV: Record<Role, Item[]> = {
  employee: [
    { href: "/order", label: "nav.order", icon: UtensilsCrossed },
    { href: "/account", label: "nav.account", icon: UserRound },
  ],
  accounting: STAFF_NAV,
  admin: STAFF_NAV,
  caterer: [
    { href: "/catering", label: "nav.orders", icon: ClipboardList, exact: true },
    { href: "/catering/menu", label: "nav.menu", icon: ChefHat },
    { href: "/account", label: "nav.account", icon: UserRound },
  ],
};

export function AppNav({ role, name, ordersMeals }: { role: Role; name: string; ordersMeals: boolean }) {
  const { t } = useT();
  const path = usePathname();
  const items = NAV[role].filter((i) => ordersMeals || i.href !== "/order");
  const isActive = (i: Item) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <>
      {/* On phones, the order page (its own week + day bar) and Cont (its own title) go without this header. */}
      <header
        className={`sticky top-0 z-30 border-b border-slate-200/80 bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75 ${
          path === "/order" || path === "/account" ? "max-lg:hidden" : ""
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="shrink-0" aria-label="Prânz Balkan">
            <Logo className="size-10" />
          </Link>
          <nav className="hidden flex-1 items-center gap-1 lg:flex">
            {items
              .filter((i) => i.href !== "/account")
              .map((i) => (
                <NavLink key={i.href} href={i.href} active={isActive(i)}>
                  {t(i.label)}
                </NavLink>
              ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {isStaff(role) && (
              <Link
                href="/admin/activity"
                aria-label={t("nav.activity")}
                title={t("nav.activity")}
                className={`flex size-9 items-center justify-center rounded-lg ${path.startsWith("/admin/activity") ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"}`}
              >
                <History className="size-5" />
              </Link>
            )}
            {isStaff(role) && (
              <Link
                href="/admin/settings"
                aria-label={t("nav.settings")}
                className={`flex size-9 items-center justify-center rounded-lg ${path.startsWith("/admin/settings") ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"}`}
              >
                <Settings className="size-5" />
              </Link>
            )}
            <Link href="/account" aria-label={t("nav.account")} title={name} className="group flex min-w-0 items-center gap-2.5 rounded-full">
              {name && (
                <span className="max-w-[45vw] truncate text-sm font-medium text-slate-700 group-hover:text-slate-900 sm:max-w-56">{name}</span>
              )}
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ${path === "/account" ? "bg-brand text-white ring-brand" : "bg-brand-50 text-brand-700 ring-brand-100 group-hover:bg-brand-100"}`}
              >
                {initials || <UserRound className="size-4" />}
              </span>
            </Link>
            <form action={logout} className="hidden lg:block">
              <button className="flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label={t("logout")} title={t("logout")}>
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Bottom tab bar on phones */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-card/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg">
          {items.map((i) => {
            const active = isActive(i);
            const Icon = i.icon;
            return (
              <Link
                key={i.href}
                href={i.href}
                className={`flex flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium ${active ? "text-brand" : "text-slate-500"}`}
              >
                <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 1.8} />
                <span className="max-w-full truncate px-1">{t(i.label)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
