// The daily cron, called by Vercel Cron (vercel.json) with
// "Authorization: Bearer $CRON_SECRET". Answers and logs counts only.
//
// 1. The 30-day cleanup (cleanup.ts) always runs, whatever WAITLIST_FORM or
//    WAITLIST_LAUNCHED say, since rows may already exist.
// 2. The emails (jobs.ts) go out only when the real waitlist is on
//    (WAITLIST_FORM=supabase).
// Either part failing makes the run answer 500, after the other has run.
// Free of Next.js imports so it can be tested with node --test.

import { getSending } from "./backend.ts";
import { getCleanupStore, runCleanup, type CleanupResult } from "./cleanup.ts";
import { runDailyJob, type JobResult } from "./jobs.ts";
import { getWaitlistMode } from "./mode.ts";

type Env = Record<string, string | undefined>;

export interface CronDeps {
  env?: Env;
  fetchImpl?: typeof fetch;
  now?: Date;
  /** The email part; replaced in tests. */
  runJob?: (env: Env, fetchImpl: typeof fetch) => Promise<JobResult>;
}

export async function handleWaitlistCron(request: Request, deps: CronDeps = {}): Promise<Response> {
  const { env = process.env, fetchImpl = fetch, now = new Date() } = deps;
  const runJob = deps.runJob ?? ((e: Env, f: typeof fetch) => runDailyJob(getSending(e, f)));

  const secret = env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }

  let failed = false;
  let cleanup: CleanupResult | { error: string };
  try {
    cleanup = await runCleanup(getCleanupStore(env, fetchImpl), { now });
    console.log(`Waitlist cleanup deleted ${cleanup.unsubscribed} unsubscribed, ${cleanup.afterReady} after email 3`);
  } catch {
    // No error details: they could carry an address.
    failed = true;
    cleanup = { error: "cleanup failed" };
    console.error("Waitlist cleanup failed");
  }

  let sending: JobResult | { skipped: string } | { error: string };
  if (getWaitlistMode(env) !== "supabase") {
    sending = { skipped: "waitlist is not on" };
  } else {
    try {
      const result = await runJob(env, fetchImpl);
      if (result.readyMissing) {
        // Setting names only. Launched, but email 3 can't go out to new joiners.
        console.warn(`Waitlist launched but email 3 is not set up: ${result.readyMissing.join(", ")}`);
      }
      sending = result;
    } catch {
      failed = true;
      sending = { error: "daily job failed" };
    }
  }

  return Response.json({ cleanup, sending }, { status: failed ? 500 : 200 });
}
