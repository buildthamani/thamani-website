import { handleWaitlistCron } from "@/lib/waitlist/cron";

export const dynamic = "force-dynamic";
// Up to 80 sends a run, 0.6 s apart.
export const maxDuration = 60;

// Called once a day by Vercel Cron (vercel.json). The 30-day cleanup always
// runs; the emails only when WAITLIST_FORM=supabase. See cron.ts.
export function GET(request: Request) {
  return handleWaitlistCron(request);
}
