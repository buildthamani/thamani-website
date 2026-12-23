import { getSending } from "@/lib/waitlist/backend";
import { runDailyJob } from "@/lib/waitlist/jobs";
import { getWaitlistMode } from "@/lib/waitlist/mode";

export const dynamic = "force-dynamic";
// Up to 80 sends a run, 0.6 s apart.
export const maxDuration = 60;

// Called once a day by Vercel Cron (vercel.json), which sends
// "Authorization: Bearer $CRON_SECRET". Does nothing unless the real
// waitlist is on (WAITLIST_FORM=supabase). Answers with counts only.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  if (getWaitlistMode() !== "supabase") {
    return Response.json({ skipped: "waitlist is not on" });
  }
  try {
    const result = await runDailyJob(getSending());
    if (result.readyMissing) {
      // Setting names only. Launched, but email 3 can't go out to new joiners.
      console.warn(`Waitlist launched but email 3 is not set up: ${result.readyMissing.join(", ")}`);
    }
    return Response.json(result);
  } catch {
    // No error details: they could carry an address.
    return Response.json({ error: "daily job failed" }, { status: 500 });
  }
}
