import "server-only";

/** Vercel Cron sends "Authorization: Bearer $CRON_SECRET". Without the secret, jobs only run in development. */
export function cronAllowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${secret}`;
}
