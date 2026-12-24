// The 30-day waitlist cleanup, run by the daily cron (see vercel.json) before
// any sending. The privacy policy promises that a waitlist address is deleted
// 30 days after the person unsubscribes (unsubscribed_at). Exactly 30 days or
// more is deleted; 29 days is kept. People who stay subscribed are kept, also
// after launch and after email 3.
//
// It runs whatever WAITLIST_FORM and WAITLIST_LAUNCHED say, since rows may
// already exist, and needs only SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Returns counts only, never addresses.

import { SupabaseWaitlistStore } from "./supabase.ts";

export const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface CleanupStore {
  /** Deletes every row with unsubscribed_at at or before `cutoff`. Returns how many went. */
  deleteUnsubscribedOnOrBefore(cutoff: Date): Promise<number>;
}

export interface CleanupResult {
  /** Deleted 30 days after unsubscribing. */
  unsubscribed: number;
}

export function retentionCutoff(now: Date): Date {
  return new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
}

export async function runCleanup(store: CleanupStore, { now = new Date() }: { now?: Date } = {}): Promise<CleanupResult> {
  const unsubscribed = await store.deleteUnsubscribedOnOrBefore(retentionCutoff(now));
  return { unsubscribed };
}

export class CleanupConfigError extends Error {
  constructor(missing: string[]) {
    // Names of settings only, never their values.
    super(`Waitlist cleanup settings missing: ${missing.join(", ")}`);
    this.name = "CleanupConfigError";
  }
}

/** The Supabase store with only the two settings the cleanup needs. */
export function getCleanupStore(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): CleanupStore {
  const url = env.SUPABASE_URL?.trim() ?? "";
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  const missing = [
    ...(!url || url.includes("REPLACE_ME") ? ["SUPABASE_URL"] : []),
    ...(!key || key.includes("REPLACE_ME") ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
  ];
  if (missing.length > 0) throw new CleanupConfigError(missing);
  return new SupabaseWaitlistStore(url.replace(/\/+$/, ""), key, fetchImpl);
}
