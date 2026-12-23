// The real waitlist store: public.waitlist_signups in Supabase, through its
// REST API (PostgREST) with the service-role key. Plain fetch, no SDK, so
// nothing extra is bundled. Server only.
//
// Errors carry only the operation and the HTTP status, never the response
// body, which could echo an email address back.

import type { AddResult, Signup, WaitlistSendingStore } from "./store.ts";

type Fetch = typeof fetch;

export class SupabaseError extends Error {
  constructor(operation: string, status: number) {
    super(`Supabase ${operation} failed (${status})`);
    this.name = "SupabaseError";
  }
}

export class SupabaseWaitlistStore implements WaitlistSendingStore {
  private readonly url: string;
  private readonly key: string;
  private readonly fetch: Fetch;

  constructor(url: string, serviceRoleKey: string, fetchImpl: Fetch = fetch) {
    this.url = url;
    this.key = serviceRoleKey;
    this.fetch = fetchImpl;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  private async request(operation: string, path: string, init: RequestInit): Promise<Response> {
    const res = await this.fetch(`${this.url}/rest/v1/${path}`, init);
    if (!res.ok) throw new SupabaseError(operation, res.status);
    return res;
  }

  async add(email: string): Promise<AddResult> {
    // insert ... on conflict (email) do nothing, returning id
    const res = await this.request("insert", "waitlist_signups?on_conflict=email&select=id", {
      method: "POST",
      headers: this.headers({ Prefer: "resolution=ignore-duplicates,return=representation" }),
      body: JSON.stringify({ email }),
    });
    const rows = (await res.json()) as { id: number }[];
    return rows.length > 0 ? { result: "added", id: rows[0].id } : { result: "exists" };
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
    const query = ["select=id,email", "unsubscribed_at=is.null", ...filters, "order=joined_at.asc", `limit=${limit}`];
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
      headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_key: key, p_window_seconds: this.windowSeconds, p_max: this.max }),
    });
    if (!res.ok) throw new SupabaseError("rate limit", res.status);
    return (await res.json()) === true;
  }
}
