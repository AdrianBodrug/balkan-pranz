/** The app icon ("B|P Meniul"): the brand mark with a covered dish, fork and knife. Transparent corners. */
export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/app-icon.png" alt="Prânz Balkan" className={`${className} shrink-0 object-contain`} />
  );
}
