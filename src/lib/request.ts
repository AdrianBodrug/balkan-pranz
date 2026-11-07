import "server-only";
import { headers } from "next/headers";

/** Client network address. On Vercel the platform sets these headers itself, so they can't be spoofed. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const ip =
    h.get("x-vercel-forwarded-for")?.split(",")[0] ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0] ??
    "local";
  return ip.trim().slice(0, 64) || "local";
}
