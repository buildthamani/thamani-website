// Email 3, "Thamani is ready for your iPhone", sent by hand at launch.
//
//   node --env-file=.env.local scripts/send-ready-email.ts           # dry run: counts only
//   node --env-file=.env.local scripts/send-ready-email.ts --send    # sends
//
// Needs the waitlist settings from src/lib/waitlist/config.ts plus:
//   READY_APP_STORE_URL     the App Store link
//   READY_SETUP_GUIDE_URL   the Shortcut setup guide
//   READY_FREE_DAYS_TERMS   optional: only if the free days work in the released
//                           iPhone app; the exact iPhone terms and App Store
//                           price, which follow "You can use Thamani free for up
//                           to 14 days."
// WAITLIST_EMAIL_REPLY_TO must be the inbox of whoever answers replies.
//
// Sends to everyone not unsubscribed who hasn't had it yet, up to
// WAITLIST_DAILY_SEND_CAP per run (Resend's free plan stops at 100 a day), so
// run it once a day until it reports 0 left. Prints counts only, never addresses.

import { getSending, sendWaitlistEmail } from "../src/lib/waitlist/backend.ts";
import { readyEmail } from "../src/lib/waitlist/emails.ts";
import { MailerError } from "../src/lib/waitlist/mailer.ts";

const send = process.argv.includes("--send");
const appStoreUrl = process.env.READY_APP_STORE_URL?.trim() ?? "";
const setupGuideUrl = process.env.READY_SETUP_GUIDE_URL?.trim() ?? "";
const freeDaysTerms = process.env.READY_FREE_DAYS_TERMS?.trim() || undefined;

if (!/^https:\/\//.test(appStoreUrl) || !/^https:\/\//.test(setupGuideUrl)) {
  console.error("Set READY_APP_STORE_URL and READY_SETUP_GUIDE_URL (https links) first.");
  process.exit(1);
}

const sending = getSending();
const content = readyEmail({ appStoreUrl, setupGuideUrl, freeDaysTerms });
const due = await sending.store.dueReady(sending.config.dailySendCap);

if (!send) {
  console.log(`Dry run: ${due.length} would get email 3 in this run (cap ${sending.config.dailySendCap}).`);
  console.log(`Free-days paragraph: ${freeDaysTerms ? "included" : "left out"}. Add --send to send.`);
  process.exit(0);
}

let sent = 0;
let failed = 0;
for (const signup of due) {
  try {
    await sendWaitlistEmail(sending, signup, "ready", content);
    sent++;
  } catch (error) {
    failed++;
    if (error instanceof MailerError && error.status === 429) break;
  }
  await new Promise((resolve) => setTimeout(resolve, 600));
}
console.log(`Sent ${sent}, failed ${failed}. Run again tomorrow if more are left.`);
