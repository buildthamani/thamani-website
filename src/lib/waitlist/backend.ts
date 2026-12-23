// Picks the store, rate limit and mailer for the WAITLIST_FORM setting.
// Server only, and free of Next.js imports so it can be tested with node --test.

import { readWaitlistConfig, type WaitlistConfig } from "./config.ts";
import { renderEmail, welcomeEmail, type EmailContent } from "./emails.ts";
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
  /** Sends email 1 to a new signup. Absent on the stand-in, which sends nothing. */
  welcome?: (signup: Signup) => Promise<void>;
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

const COLUMN = {
  welcome: "welcome_sent_at",
  setup: "setup_sent_at",
  ready: "ready_sent_at",
} as const;

/** Sends one waitlist email and records it. The caller has already skipped unsubscribed people. */
export async function sendWaitlistEmail(
  sending: Sending,
  signup: Signup,
  kind: keyof typeof COLUMN,
  content: EmailContent,
): Promise<void> {
  const token = createUnsubscribeToken(signup.id, sending.config.secret);
  const rendered = renderEmail(content, sending.config.siteUrl, token);
  // A rejoin after unsubscribing gets a new key, so Resend doesn't drop the new welcome as a repeat.
  const round = kind === "welcome" && signup.round ? `-${signup.round}` : "";
  await sending.mailer.send({
    to: signup.email,
    ...rendered,
    idempotencyKey: `waitlist-${kind}-${signup.id}${round}`,
  });
  await sending.store.markSent(signup.id, COLUMN[kind]);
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
    welcome: (signup) => sendWaitlistEmail(sending, signup, "welcome", welcomeEmail),
  };
}
