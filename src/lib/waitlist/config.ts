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
  /**
   * Days after joining that email 2 (the story) goes out. Email 2 is always
   * on before launch: email 1 promises it, so the two go live together.
   */
  storyEmailDelayDays: number;
  /**
   * WAITLIST_STORY_START: when the new email 1 (which promises the story)
   * went live, as an ISO time. People whose welcome went out before it are
   * early joiners and get "I have a short story for you." in email 2. Unset
   * or invalid: everyone gets that line, which is right for early joiners and
   * still reads well for the rest.
   */
  storyStart?: Date;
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

/**
 * Email 3 needs only the App Store link. It has no setup guide link and no
 * free-days paragraph, so READY_SETUP_GUIDE_URL and READY_FREE_DAYS_TERMS are
 * no longer read.
 */
export const READY_ENV = ["READY_APP_STORE_URL"] as const;

/** READY_APP_STORE_URL must be set, https, and not a placeholder. */
export function readReadyInputs(env: Record<string, string | undefined> = process.env): ReadyCheck {
  const value = (name: (typeof READY_ENV)[number]) => env[name]?.trim() ?? "";
  const missing = READY_ENV.filter((name) => {
    const v = value(name);
    return !v || v.includes(PLACEHOLDER) || !/^https:\/\/\S+$/.test(v);
  });
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, inputs: { appStoreUrl: value("READY_APP_STORE_URL") } };
}

function isoTime(value: string | undefined): Date | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  const date = new Date(v);
  return Number.isNaN(date.getTime()) ? undefined : date;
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
    // WAITLIST_SETUP_EMAIL is no longer read: email 2 goes live with email 1.
    storyEmailDelayDays: positiveInt(env.WAITLIST_SETUP_EMAIL_DELAY_DAYS, 3),
    storyStart: isoTime(env.WAITLIST_STORY_START),
    dailySendCap: positiveInt(env.WAITLIST_DAILY_SEND_CAP, 80),
    launched: env.WAITLIST_LAUNCHED?.trim().toLowerCase() === "on",
    ready: readReadyInputs(env),
  };
}
