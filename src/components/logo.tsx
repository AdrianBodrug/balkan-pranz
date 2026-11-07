/** Balkan Pharmaceuticals B|P mark: blue in the light theme, white in the dark theme. */
export function Logo({ className = "h-9 w-auto" }: { className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.svg" alt="Balkan Pharmaceuticals" className={`${className} dark:hidden`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-dark.svg" alt="Balkan Pharmaceuticals" className={`${className} hidden dark:block`} />
    </>
  );
}
