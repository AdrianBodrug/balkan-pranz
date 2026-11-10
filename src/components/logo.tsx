/** The vector Balkan Pharmaceuticals lunch badge. */
export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/app-icon.svg" alt="Prânz Balkan" className={`${className} shrink-0 object-contain`} />
  );
}
