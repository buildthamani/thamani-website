import { runDryRun } from "@/lib/waitlist/dry-run";

// TEMPORARY: the one-off production dry run (src/lib/waitlist/dry-run.ts).
// A follow-up PR removes this route and its vercel.json cron entry.
//
// Eric runs it from Vercel → Settings → Cron Jobs → Run, so Vercel sends
// "Authorization: Bearer $CRON_SECRET" and the secret never leaves Vercel.
// It logs and answers with booleans and HTTP status codes only.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  try {
    const report = await runDryRun();
    console.log(`waitlist dry-run ${JSON.stringify(report)}`);
    return Response.json(report);
  } catch {
    // No error details: they could carry a value.
    console.log("waitlist dry-run failed");
    return Response.json({ error: "dry run failed" }, { status: 500 });
  }
}
