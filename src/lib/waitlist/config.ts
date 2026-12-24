// Server-only settings for the real waitlist (WAITLIST_FORM=supabase).
// None of these are NEXT_PUBLIC_, so none reach the browser.

import type { ReadyEmailInputs } from "./emails.ts";

/** Email 3's links and terms, or the names (never values) of what's missing. */
export type ReadyCheck = { ok: true; inputs: ReadyEmailInputs } | { ok: false; missing: string[] };

export interface WaitlistConfig {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  resendApiKey: string;
  /** "Anne at Thamani <address>": the waitlist emails come from Anne. */
  from: string;
  replyTo: string;
  siteUrl: string;
  /** Signs unsubscribe links and hashes visitor addresses for the rate limit. */
  secret: string;
  setupEmailOn: boolean;
  setupEmailDelayDays: number;
  dailySendCap: number;
  /**
   * WAITLIST_LAUNCHED=on once the iPhone app is out: new joiners (and people
   * rejoining) get email 3 straight away instead of email 1, and the daily
   * job sends no more emails 1 or 2.
   */
  launched: boolean;
  ready: ReadyCheck;
}

export const SENDER_NAME = "Anne at Thamani";
const PLACEHOLDER = "REPLACE_ME";

export const REQUIRED_ENV = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RESEND_API_KEY",
  "WAITLIST_UNSUBSCRIBE_SECRET",
  "WAITLIST_EMAIL_FROM_ADDRESS",
  "WAITLIST_EMAIL_REPLY_TO",
] as const;

export class WaitlistConfigError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) {
    // Names of settings only, never their values.
    super(`Waitlist settings missing: ${missing.join(", ")}`);
    this.name = "WaitlistConfigError";
    this.missing = missing;
  }
}

export const READY_ENV = ["READY_APP_STORE_URL", "READY_SETUP_GUIDE_URL", "READY_FREE_DAYS_TERMS"] as const;

/**
 * All three READY_* values must be set, without placeholders, before email 3
 * can go out. The links must be https. READY_FREE_DAYS_TERMS=none leaves the
 * free-days paragraph out (for when the free days don't work in the released
 * iPhone app); anything else is the text after "You can use Thamani free for
 * up to 14 days."
 */
export function readReadyInputs(env: Record<string, string | undefined> = process.env): ReadyCheck {
  const value = (name: (typeof READY_ENV)[number]) => env[name]?.trim() ?? "";
  const missing = READY_ENV.filter((name) => {
    const v = value(name);
    if (!v || v.includes(PLACEHOLDER)) return true;
    return name !== "READY_FREE_DAYS_TERMS" && !/^https:\/\/\S+$/.test(v);
  });
  if (missing.length > 0) return { ok: false, missing };
  const terms = value("READY_FREE_DAYS_TERMS");
  return {
    ok: true,
    inputs: {
      appStoreUrl: value("READY_APP_STORE_URL"),
      setupGuideUrl: value("READY_SETUP_GUIDE_URL"),
      freeDaysTerms: terms.toLowerCase() === "none" ? undefined : terms,
    },
  };
}

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function readWaitlistConfig(env: Record<string, string | undefined> = process.env): WaitlistConfig {
  const missing: string[] = REQUIRED_ENV.filter((name) => {
    const value = env[name]?.trim();
    return !value || value.includes(PLACEHOLDER);
  });
  if (env.WAITLIST_UNSUBSCRIBE_SECRET && env.WAITLIST_UNSUBSCRIBE_SECRET.trim().length < 32) {
    missing.push("WAITLIST_UNSUBSCRIBE_SECRET (at least 32 characters)");
  }
  if (missing.length > 0) throw new WaitlistConfigError(missing);

  return {
    supabaseUrl: env.SUPABASE_URL!.trim().replace(/\/+$/, ""),
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
    resendApiKey: env.RESEND_API_KEY!.trim(),
    from: `${SENDER_NAME} <${env.WAITLIST_EMAIL_FROM_ADDRESS!.trim()}>`,
    replyTo: env.WAITLIST_EMAIL_REPLY_TO!.trim(),
    siteUrl: (env.WAITLIST_SITE_URL?.trim() || "https://www.thamani.app").replace(/\/+$/, ""),
    secret: env.WAITLIST_UNSUBSCRIBE_SECRET!.trim(),
    setupEmailOn: env.WAITLIST_SETUP_EMAIL?.trim().toLowerCase() === "on",
    setupEmailDelayDays: positiveInt(env.WAITLIST_SETUP_EMAIL_DELAY_DAYS, 3),
    dailySendCap: positiveInt(env.WAITLIST_DAILY_SEND_CAP, 80),
    launched: env.WAITLIST_LAUNCHED?.trim().toLowerCase() === "on",
    ready: readReadyInputs(env),
  };
}
