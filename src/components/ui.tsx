import Link from "next/link";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "destructive";
const base =
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none select-none";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-700 active:bg-brand-800 shadow-sm dark:hover:bg-[#655e54] dark:active:bg-[#4e4942]",
  secondary: "bg-card text-slate-800 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 active:bg-slate-100",
  ghost: "text-slate-600 hover:bg-slate-100 active:bg-slate-200",
  danger: "bg-card text-red-600 ring-1 ring-inset ring-red-200 hover:bg-red-50",
  // Solid red; dark mode pins the usual red because the theme lightens red-600 there.
  destructive: "bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800 dark:bg-[#dc2626] dark:hover:bg-[#b91c1c]",
};
const sizes = { sm: "h-9 px-3", md: "h-11 px-4", lg: "h-12 px-5 text-base" };

export function btn(variant: Variant = "primary", size: keyof typeof sizes = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-2xl bg-card ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions, actionsClassName = "" }: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  actionsClassName?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-slate-500">{subtitle}</div>}
      </div>
      {actions && <div className={`flex flex-wrap items-center gap-2 ${actionsClassName}`}>{actions}</div>}
    </div>
  );
}

export const inputCls =
  "block w-full rounded-xl border-0 bg-card px-3.5 h-11 text-[16px] sm:text-sm text-slate-900 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand outline-none";
export const labelCls = "mb-1.5 block text-sm font-medium text-slate-700";

export function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
    >
      {children}
    </Link>
  );
}
