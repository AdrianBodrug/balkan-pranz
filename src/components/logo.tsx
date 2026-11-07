/** Swap public/brand/logo.svg for the official logo — this component needs no change. */
export function Logo({ className = "h-9 w-auto" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/logo.svg" alt="Balkan Pharmaceuticals" className={className} />;
}
