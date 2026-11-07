/** The app icon (B|P on a plate, with fork and knife): light or dark variant to match the theme. */
export function Logo({ className = "size-9" }: { className?: string }) {
  const base = `${className} shrink-0 rounded-[22%] shadow-sm ring-1 ring-black/5`;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/icon-light.svg" alt="Prânz Balkan" className={`${base} dark:hidden`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/icon-dark.svg" alt="Prânz Balkan" className={`${base} hidden dark:block`} />
    </>
  );
}
