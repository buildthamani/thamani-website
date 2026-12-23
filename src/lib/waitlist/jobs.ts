// The daily waitlist job, run by Vercel Cron (see vercel.json):
//   1. retries welcome emails that didn't go out when the person joined;
//   2. sends email 2 (how setup works) a few days after joining, only when
//      WAITLIST_SETUP_EMAIL=on.
// Everyone with unsubscribed_at set is skipped by the store's queries.
// Once WAITLIST_LAUNCHED=on it sends nothing: emails 1 and 2 are for before
// launch, and email 3 goes out from the join route and the launch script.
// It still reports any missing READY_* settings (names only).
// Returns counts only, never addresses.

import { sendWaitlistEmail, type Sending } from "./backend.ts";
import { setupEmail, welcomeEmail } from "./emails.ts";
import { MailerError } from "./mailer.ts";

export interface JobResult {
  welcome: { sent: number; failed: number };
  setup: { sent: number; failed: number; on: boolean };
  stoppedEarly: boolean;
  launched: boolean;
  /** Launched but email 3 can't go out: the READY_* settings to add. */
  readyMissing?: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
// Leave fresh joins to the join route, which sends their welcome itself.
const WELCOME_GRACE_MS = 15 * 60 * 1000;
// Resend's default limit is a few requests a second.
const GAP_MS = 600;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runDailyJob(
  sending: Sending,
  { now = new Date(), sleep = wait }: { now?: Date; sleep?: (ms: number) => Promise<unknown> } = {},
): Promise<JobResult> {
  const { config, store } = sending;
  const result: JobResult = {
    welcome: { sent: 0, failed: 0 },
    setup: { sent: 0, failed: 0, on: config.setupEmailOn },
    stoppedEarly: false,
    launched: config.launched,
  };
  if (config.launched) {
    if (!config.ready.ok) result.readyMissing = config.ready.missing;
    return result;
  }
  let budget = config.dailySendCap;

  const run = async (
    signups: { id: number; email: string }[],
    kind: "welcome" | "setup",
    tally: { sent: number; failed: number },
  ) => {
    for (const signup of signups) {
      if (budget <= 0 || result.stoppedEarly) return;
      try {
        await sendWaitlistEmail(sending, signup, kind, kind === "welcome" ? welcomeEmail : setupEmail);
        tally.sent++;
      } catch (error) {
        tally.failed++;
        // 429: Resend's rate or daily limit (100 a day on the free plan). Try again tomorrow.
        if (error instanceof MailerError && error.status === 429) result.stoppedEarly = true;
      }
      budget--;
      await sleep(GAP_MS);
    }
  };

  const dueWelcome = await store.dueWelcome(new Date(now.getTime() - WELCOME_GRACE_MS), budget);
  await run(dueWelcome, "welcome", result.welcome);

  if (config.setupEmailOn && budget > 0 && !result.stoppedEarly) {
    const before = new Date(now.getTime() - config.setupEmailDelayDays * DAY_MS);
    const dueSetup = await store.dueSetup(before, budget);
    await run(dueSetup, "setup", result.setup);
  }
  return result;
}
