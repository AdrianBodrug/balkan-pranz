import { cronAllowed } from "@/lib/cron";
import { runOrderEmails } from "@/lib/jobs";

/** Daily: once a week's deadline has passed, email its orders to the caterer. */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runOrderEmails());
}
