// The real waitlist store: public.waitlist_signups in Supabase, through its
// REST API (PostgREST) with the service-role key. Plain fetch, no SDK, so
// nothing extra is bundled. Server only.
//
// Errors carry only the operation and the HTTP status, never the response
// body, which could echo an email address back.

import type { CleanupStore } from "./cleanup.ts";
import type { AddResult, Signup, WaitlistSendingStore } from "./store.ts";

type Fetch = typeof fetch;

/**
 * Headers for the REST API. The new secret keys (sb_secret_...) are not JWTs,
 * so they go on the apikey header only: Supabase says "Send publishable and
 * secret keys on the `apikey` header, not on `Authorization: Bearer`"
 * (https://supabase.com/docs/guides/getting-started/api-keys). A legacy
 * service_role key is a JWT and keeps the Bearer header it has always had.
 */
export function supabaseHeaders(key: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
  return { ...headers, ...extra };
}

export class SupabaseError extends Error {
  constructor(operation: string, status: number) {
    super(`Supabase ${operation} failed (${status})`);
    this.name = "SupabaseError";
  }
}

export class SupabaseWaitlistStore implements WaitlistSendingStore, CleanupStore {
  private readonly url: string;
  private readonly key: string;
  private readonly fetch: Fetch;

  constructor(url: string, serviceRoleKey: string, fetchImpl: Fetch = fetch) {
    this.url = url;
    this.key = serviceRoleKey;
    this.fetch = fetchImpl;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return supabaseHeaders(this.key, extra);
  }

  private async request(operation: string, path: string, init: RequestInit): Promise<Response> {
    const res = await this.fetch(`${this.url}/rest/v1/${path}`, init);
    if (!res.ok) throw new SupabaseError(operation, res.status);
    return res;
  }

  async add(email: string): Promise<AddResult> {
    // public.waitlist_join: insert ... on conflict (email) do nothing, or
    // resubscribe someone who had unsubscribed. The email goes in the body,
    // never in the URL.
    const res = await this.request("join", "rpc/waitlist_join", {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ p_email: email }),
    });
    const rows = (await res.json()) as { outcome: string; signup_id: number | null; round: number | null }[];
    const row = rows[0];
    if (row && (row.outcome === "added" || row.outcome === "rejoined") && row.signup_id !== null) {
      return { result: "added", id: row.signup_id, round: row.round ?? 0 };
    }
    return { result: "exists" };
  }

  async unsubscribe(id: number): Promise<void> {
    await this.request("unsubscribe", `waitlist_signups?id=eq.${id}&unsubscribed_at=is.null`, {
      method: "PATCH",
      headers: this.headers({ Prefer: "return=minimal" }),
      body: JSON.stringify({ unsubscribed_at: new Date().toISOString() }),
    });
  }

  async markSent(id: number, column: "welcome_sent_at" | "setup_sent_at" | "ready_sent_at"): Promise<void> {
    await this.request("mark sent", `waitlist_signups?id=eq.${id}`, {
      method: "PATCH",
      headers: this.headers({ Prefer: "return=minimal" }),
      body: JSON.stringify({ [column]: new Date().toISOString() }),
    });
  }

  private async select(operation: string, filters: string[], limit: number): Promise<Signup[]> {
    const query = ["select=id,email,round:welcome_round,welcomeSentAt:welcome_sent_at", "unsubscribed_at=is.null", ...filters, "order=joined_at.asc", `limit=${limit}`];
    const res = await this.request(operation, `waitlist_signups?${query.join("&")}`, {
      method: "GET",
      headers: this.headers(),
    });
    return (await res.json()) as Signup[];
  }

  dueWelcome(before: Date, limit: number): Promise<Signup[]> {
    return this.select(
      "select due welcome",
      ["welcome_sent_at=is.null", `joined_at=lt.${encodeURIComponent(before.toISOString())}`],
      limit,
    );
  }

  dueSetup(before: Date, limit: number): Promise<Signup[]> {
    return this.select(
      "select due setup",
      ["welcome_sent_at=not.is.null", "setup_sent_at=is.null", `joined_at=lt.${encodeURIComponent(before.toISOString())}`],
      limit,
    );
  }

  dueReady(limit: number): Promise<Signup[]> {
    return this.select("select due ready", ["ready_sent_at=is.null"], limit);
  }

  /**
   * For the 30-day cleanup (cleanup.ts). Asks for the count only
   * (return=minimal, count=exact), so no row, and so no address, comes back.
   */
  async deleteUnsubscribedOnOrBefore(cutoff: Date): Promise<number> {
    const res = await this.request("cleanup", `waitlist_signups?unsubscribed_at=lte.${encodeURIComponent(cutoff.toISOString())}`, {
      method: "DELETE",
      headers: this.headers({ Prefer: "return=minimal, count=exact" }),
    });
    // Content-Range: "*/3" (or "0-2/3"); the total follows the slash.
    const total = Number(res.headers.get("content-range")?.split("/")[1]);
    return Number.isFinite(total) ? total : 0;
  }
}

/** The shared limiter in Supabase: public.consume_rate_limit(p_key, p_window_seconds, p_max). */
export class SupabaseRateLimiter {
  private readonly url: string;
  private readonly key: string;
  private readonly fetch: Fetch;
  private readonly max: number;
  private readonly windowSeconds: number;

  constructor(url: string, serviceRoleKey: string, max: number, windowSeconds: number, fetchImpl: Fetch = fetch) {
    this.url = url;
    this.key = serviceRoleKey;
    this.max = max;
    this.windowSeconds = windowSeconds;
    this.fetch = fetchImpl;
  }

  /** `key` must already be hashed; it is stored in edge_rate_limits. */
  async consume(key: string): Promise<boolean> {
    const res = await this.fetch(`${this.url}/rest/v1/rpc/consume_rate_limit`, {
      method: "POST",
      headers: supabaseHeaders(this.key),
      body: JSON.stringify({ p_key: key, p_window_seconds: this.windowSeconds, p_max: this.max }),
    });
    if (!res.ok) throw new SupabaseError("rate limit", res.status);
    return (await res.json()) === true;
  }
}
