import { cronAllowed } from "@/lib/cron";
import { runReminders } from "@/lib/jobs";

/** Daily: push reminders to people with empty days, on the last day before the deadline. */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runReminders());
}
