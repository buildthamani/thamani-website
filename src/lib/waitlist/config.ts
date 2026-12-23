// Server-only settings for the real waitlist (WAITLIST_FORM=supabase).
// None of these are NEXT_PUBLIC_, so none reach the browser.

export interface WaitlistConfig {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  resendApiKey: string;
  /** "Eric at Thamani <address>" */
  from: string;
  replyTo: string;
  siteUrl: string;
  /** Signs unsubscribe links and hashes visitor addresses for the rate limit. */
  secret: string;
  setupEmailOn: boolean;
  setupEmailDelayDays: number;
  dailySendCap: number;
}

export const SENDER_NAME = "Eric at Thamani";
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
  };
}
