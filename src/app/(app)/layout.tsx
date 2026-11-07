import { requireUser } from "@/lib/auth";
import { AppNav } from "@/components/app-nav";
import { InstallPrompt } from "@/components/install-prompt";
import { FirstLoginPrompt } from "@/components/first-login-prompt";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  return (
    <div className="min-h-dvh bg-surface">
      <AppNav role={me.role} ordersMeals={me.ordersMeals} name={`${me.firstName} ${me.lastName}`.trim()} />
      <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:pb-12">{children}</main>
      {me.mustChangePassword && <FirstLoginPrompt />}
      <InstallPrompt />
    </div>
  );
}
