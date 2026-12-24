// Picks the store, rate limit and mailer for the WAITLIST_FORM setting.
// Server only, and free of Next.js imports so it can be tested with node --test.

import { readWaitlistConfig, type WaitlistConfig } from "./config.ts";
import { readyEmail, renderEmail, welcomeEmail, type EmailContent } from "./emails.ts";
import { ResendMailer, type Mailer } from "./mailer.ts";
import { getWaitlistMode } from "./mode.ts";
import { RateLimiter } from "./rate-limit.ts";
import {
  getMemoryStore,
  WaitlistStoreUnavailableError,
  type Signup,
  type WaitlistSendingStore,
  type WaitlistStore,
} from "./store.ts";
import { SupabaseRateLimiter, SupabaseWaitlistStore } from "./supabase.ts";
import { createUnsubscribeToken, hashForRateLimit } from "./unsubscribe.ts";

type Env = Record<string, string | undefined>;

export interface Limiter {
  /** `caller` is the visitor's raw address; implementations hash it before storing. */
  consume(caller: string): Promise<boolean> | boolean;
}

export interface Backend {
  store: WaitlistStore;
  limiter: Limiter;
  /**
   * Sends the first email to a new signup (or someone rejoining): email 1, or
   * email 3 once WAITLIST_LAUNCHED=on. Absent on the stand-in, which sends
   * nothing, and when launched without email 3's App Store link.
   */
  firstEmail?: (signup: Signup) => Promise<void>;
}

// 5 tries per visitor every 10 minutes.
const JOIN_LIMIT = { max: 5, windowSeconds: 10 * 60 };
const memoryLimiter = new RateLimiter(JOIN_LIMIT.max, JOIN_LIMIT.windowSeconds * 1000);

export interface Sending {
  store: WaitlistSendingStore;
  mailer: Mailer;
  config: WaitlistConfig;
}

/** The real store and mailer. Throws WaitlistConfigError (names only) if settings are missing. */
export function getSending(env: Env = process.env, fetchImpl: typeof fetch = fetch): Sending {
  const config = readWaitlistConfig(env);
  return {
    config,
    store: new SupabaseWaitlistStore(config.supabaseUrl, config.supabaseServiceRoleKey, fetchImpl),
    mailer: new ResendMailer(config.resendApiKey, config.from, config.replyTo, fetchImpl),
  };
}

// Every email the waitlist can send: 1 (welcome), 2 (the story, still
// recorded in setup_sent_at) and 3 (ready). There is no delay or progress
// email: email 2 says the next email is the launch, so after email 2 the only
// email anyone can get is email 3.
const COLUMN = {
  welcome: "welcome_sent_at",
  setup: "setup_sent_at",
  ready: "ready_sent_at",
} as const;

export const WAITLIST_EMAIL_KINDS = Object.keys(COLUMN) as (keyof typeof COLUMN)[];

/** Sends one waitlist email and records it. The caller has already skipped unsubscribed people. */
export async function sendWaitlistEmail(
  sending: Sending,
  signup: Signup,
  kind: keyof typeof COLUMN,
  content: EmailContent,
): Promise<void> {
  const token = createUnsubscribeToken(signup.id, sending.config.secret);
  const rendered = renderEmail(content, sending.config.siteUrl, token);
  // A rejoin after unsubscribing gets a new key, so Resend doesn't drop the new email as a repeat.
  const round = kind !== "setup" && signup.round ? `-${signup.round}` : "";
  await sending.mailer.send({
    to: signup.email,
    ...rendered,
    idempotencyKey: `waitlist-${kind}-${signup.id}${round}`,
  });
  await sending.store.markSent(signup.id, COLUMN[kind]);
}

/**
 * Email 1 before launch; email 3 after. Launched but missing
 * READY_APP_STORE_URL: undefined, so nothing is sent (the signup is still saved, and the
 * daily job reports the missing names).
 */
export function firstEmailSender(sending: Sending): ((signup: Signup) => Promise<void>) | undefined {
  const { config } = sending;
  if (!config.launched) return (signup) => sendWaitlistEmail(sending, signup, "welcome", welcomeEmail);
  if (!config.ready.ok) return undefined;
  const content = readyEmail(config.ready.inputs);
  return (signup) => sendWaitlistEmail(sending, signup, "ready", content);
}

export function getBackend(env: Env = process.env, fetchImpl: typeof fetch = fetch): Backend {
  const mode = getWaitlistMode(env);
  if (mode === "off") throw new WaitlistStoreUnavailableError();
  if (mode === "stand-in") return { store: getMemoryStore(), limiter: memoryLimiter };

  const sending = getSending(env, fetchImpl);
  const { config } = sending;
  const shared = new SupabaseRateLimiter(
    config.supabaseUrl,
    config.supabaseServiceRoleKey,
    JOIN_LIMIT.max,
    JOIN_LIMIT.windowSeconds,
    fetchImpl,
  );
  return {
    store: sending.store,
    limiter: {
      consume: (caller) => shared.consume(`waitlist-join:${hashForRateLimit(caller, config.secret)}`),
    },
    firstEmail: firstEmailSender(sending),
  };
}
