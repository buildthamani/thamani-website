// TEMPORARY: the one-off production dry run. A follow-up PR removes this file,
// its route and its vercel.json cron entry.
//
// It checks that Production has every waitlist setting, that the Supabase key
// can insert and delete in public.waitlist_signups (with a test row that is
// always removed), and that Resend accepts the key and the sender, with one
// email to Resend's test inbox only. The report holds booleans and HTTP status
// codes only: never a setting's value, a response body or an address.

import { readWaitlistConfig } from "./config.ts";
import { MailerError, ResendMailer } from "./mailer.ts";
import { getWaitlistMode } from "./mode.ts";
import { supabaseHeaders } from "./supabase.ts";

type Env = Record<string, string | undefined>;

/** Resend's test inbox: nothing is delivered, and it shows as delivered. The only recipient. */
export const DRY_RUN_RECIPIENT = "delivered@resend.dev";

const CHECKED_ENV = [
  "RESEND_API_KEY",
  "WAITLIST_EMAIL_FROM_ADDRESS",
  "WAITLIST_EMAIL_REPLY_TO",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "WAITLIST_UNSUBSCRIBE_SECRET",
  "CRON_SECRET",
] as const;

export interface DryRunReport {
  vercelEnvProduction: boolean;
  set: Record<(typeof CHECKED_ENV)[number], boolean>;
  supabaseKeyIsSbSecret: boolean;
  unsubscribeSecretLongEnough: boolean;
  fromOnThamaniApp: boolean;
  replyToOnThamaniApp: boolean;
  waitlistFormUnset: boolean;
  modeIsOff: boolean;
  configReads: boolean;
  /** null when the step could not run (config did not read, or a network error). */
  insertStatus: number | null;
  deleteStatus: number | null;
  testRowGone: boolean | null;
  /** 200 when Resend accepted the send (any 2xx), else its HTTP status. */
  resendStatus: number | null;
}

function statusOf(error: unknown): number | null {
  return error instanceof MailerError ? error.status : null;
}

export async function runDryRun(env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<DryRunReport> {
  const value = (name: string) => env[name]?.trim() ?? "";
  const report: DryRunReport = {
    vercelEnvProduction: env.VERCEL_ENV === "production",
    set: Object.fromEntries(CHECKED_ENV.map((name) => [name, value(name) !== ""])) as DryRunReport["set"],
    supabaseKeyIsSbSecret: value("SUPABASE_SERVICE_ROLE_KEY").startsWith("sb_secret_"),
    unsubscribeSecretLongEnough: value("WAITLIST_UNSUBSCRIBE_SECRET").length >= 32,
    fromOnThamaniApp: value("WAITLIST_EMAIL_FROM_ADDRESS").endsWith("@thamani.app"),
    replyToOnThamaniApp: value("WAITLIST_EMAIL_REPLY_TO").endsWith("@thamani.app"),
    waitlistFormUnset: value("WAITLIST_FORM") === "",
    modeIsOff: getWaitlistMode(env) === "off",
    configReads: false,
    insertStatus: null,
    deleteStatus: null,
    testRowGone: null,
    resendStatus: null,
  };

  let config;
  try {
    config = readWaitlistConfig(env);
    report.configReads = true;
  } catch {
    return report;
  }

  // (b) Insert a test row, then always delete it, then confirm it is gone.
  const testEmail = `dryrun-${crypto.randomUUID()}@thamani.app`;
  const table = `${config.supabaseUrl}/rest/v1/waitlist_signups`;
  let id: number | null = null;
  try {
    const res = await fetchImpl(`${table}?select=id`, {
      method: "POST",
      headers: supabaseHeaders(config.supabaseServiceRoleKey, { Prefer: "return=representation" }),
      body: JSON.stringify({ email: testEmail }),
    });
    report.insertStatus = res.status;
    if (res.ok) {
      const rows = (await res.json()) as { id: number }[];
      id = rows[0]?.id ?? null;
    }
  } catch {
    // Network error: the row may or may not exist, so the clean-up below still runs.
  } finally {
    // By id when known; otherwise by the made-up test address, so a row from a
    // half-finished insert is removed too.
    const filter = id !== null ? `id=eq.${id}` : `email=eq.${encodeURIComponent(testEmail)}`;
    try {
      const del = await fetchImpl(`${table}?${filter}`, {
        method: "DELETE",
        headers: supabaseHeaders(config.supabaseServiceRoleKey, { Prefer: "return=minimal" }),
      });
      report.deleteStatus = del.status;
      const check = await fetchImpl(`${table}?select=id&email=eq.${encodeURIComponent(testEmail)}`, {
        method: "GET",
        headers: supabaseHeaders(config.supabaseServiceRoleKey),
      });
      if (check.ok) report.testRowGone = ((await check.json()) as unknown[]).length === 0;
    } catch {
      // Left null: the report then shows the clean-up did not finish.
    }
  }

  // (c) One email, to Resend's test inbox only.
  try {
    const mailer = new ResendMailer(config.resendApiKey, config.from, config.replyTo, fetchImpl);
    await mailer.send({
      to: DRY_RUN_RECIPIENT,
      subject: "Thamani waitlist dry run",
      text: "Dry run of the Thamani waitlist sender. No action needed.",
      html: "<p>Dry run of the Thamani waitlist sender. No action needed.</p>",
      headers: {},
      idempotencyKey: `waitlist-dry-run-${crypto.randomUUID()}`,
    });
    report.resendStatus = 200;
  } catch (error) {
    report.resendStatus = statusOf(error);
  }

  return report;
}
