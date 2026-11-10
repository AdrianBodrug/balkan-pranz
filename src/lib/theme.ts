import "server-only";
import { cookies } from "next/headers";

export type Theme = "light" | "dark";
export const THEME_COOKIE = "theme";
export const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark";

/** Per-device choice; light is the default (the company look). */
export async function getTheme(): Promise<Theme> {
  const v = (await cookies()).get(THEME_COOKIE)?.value;
  return isTheme(v) ? v : "light";
}

/** Browser/status-bar colour and home-screen tile background per theme. */
export const THEME_COLOR: Record<Theme, string> = { light: "#ffffff", dark: "#191816" };
