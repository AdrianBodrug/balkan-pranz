/**
 * The app icon (B|P on a plate, with fork and knife). Inside the app we always show the brand-blue
 * version: it stands out on both the white and the dark header. The near-black "dark" variant is
 * only used for the home-screen shortcut, where it sits on a dark wallpaper.
 */
export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/icon-light.svg"
      alt="Prânz Balkan"
      className={`${className} shrink-0 rounded-[22%] shadow-sm ring-1 ring-black/5 dark:shadow-none dark:ring-white/15`}
    />
  );
}
