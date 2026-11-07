"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { setTheme } from "@/app/actions/session";
import { useT } from "@/lib/i18n/client";

export function ThemeSwitch({ current }: { current: "light" | "dark" }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const opts = [
    { v: "light" as const, label: t("theme.light"), Icon: Sun },
    { v: "dark" as const, label: t("theme.dark"), Icon: Moon },
  ];
  return (
    <div className={`inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold ${pending ? "opacity-60" : ""}`}>
        {opts.map(({ v, label, Icon }) => (
          <button
            key={v}
            type="button"
            aria-pressed={current === v}
            onClick={() =>
              current !== v &&
              start(async () => {
                await setTheme(v);
                router.refresh();
              })
            }
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors ${current === v ? "bg-card text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
          >
            <Icon className="size-3.5" /> {label}
          </button>
        ))}
    </div>
  );
}
