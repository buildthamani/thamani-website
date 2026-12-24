// The daily waitlist job, run by Vercel Cron (see vercel.json):
//   1. retries welcome emails that didn't go out when the person joined;
//   2. sends email 2 (the story) a few days after joining. It is always on
//      before launch, because email 1 promises it: the two go live together.
//      Early joiners (see isEarlyJoiner) get its one-line variant.
// Nothing else: there is no delay or progress email. Email 2 says the next
// email is the launch, so after it the only email is email 3.
// Everyone with unsubscribed_at set is skipped by the store's queries.
// Once WAITLIST_LAUNCHED=on it sends nothing: emails 1 and 2 are for before
// launch, and email 3 goes out from the join route and the launch script.
// It still reports a missing READY_APP_STORE_URL (the name only).
// Returns counts only, never addresses.

import { sendWaitlistEmail, type Sending } from "./backend.ts";
import { storyEmail, welcomeEmail } from "./emails.ts";
import { MailerError } from "./mailer.ts";
import type { Signup } from "./store.ts";

export interface JobResult {
  welcome: { sent: number; failed: number };
  setup: { sent: number; failed: number };
  stoppedEarly: boolean;
  launched: boolean;
  /** Launched but email 3 can't go out: the READY_* setting to add. */
  readyMissing?: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
// Leave fresh joins to the join route, which sends their welcome itself.
const WELCOME_GRACE_MS = 15 * 60 * 1000;
// Resend's default limit is a few requests a second.
const GAP_MS = 600;

/**
 * Early joiners got the old email 1, which never promised a story, so email
 * 2 tells them "I have a short story for you." instead of "I promised you a
 * story, so here it is." An early joiner is anyone whose welcome_sent_at is
 * before WAITLIST_STORY_START (when the new email 1 went live). Without that
 * setting everyone counts as an early joiner, since the early line is never
 * wrong.
 */
export function isEarlyJoiner(welcomeSentAt: string | null | undefined, storyStart: Date | undefined): boolean {
  if (!storyStart || !welcomeSentAt) return true;
  const sent = new Date(welcomeSentAt).getTime();
  return Number.isNaN(sent) || sent < storyStart.getTime();
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runDailyJob(
  sending: Sending,
  { now = new Date(), sleep = wait }: { now?: Date; sleep?: (ms: number) => Promise<unknown> } = {},
): Promise<JobResult> {
  const { config, store } = sending;
  const result: JobResult = {
    welcome: { sent: 0, failed: 0 },
    setup: { sent: 0, failed: 0 },
    stoppedEarly: false,
    launched: config.launched,
  };
  if (config.launched) {
    if (!config.ready.ok) result.readyMissing = config.ready.missing;
    return result;
  }
  let budget = config.dailySendCap;

  const run = async (
    signups: Signup[],
    kind: "welcome" | "setup",
    tally: { sent: number; failed: number },
  ) => {
    for (const signup of signups) {
      if (budget <= 0 || result.stoppedEarly) return;
      try {
        const content =
          kind === "welcome"
            ? welcomeEmail
            : storyEmail({ earlyJoiner: isEarlyJoiner(signup.welcomeSentAt, config.storyStart) });
        await sendWaitlistEmail(sending, signup, kind, content);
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

  if (budget > 0 && !result.stoppedEarly) {
    const before = new Date(now.getTime() - config.storyEmailDelayDays * DAY_MS);
    const dueSetup = await store.dueSetup(before, budget);
    await run(dueSetup, "setup", result.setup);
  }
  return result;
}
