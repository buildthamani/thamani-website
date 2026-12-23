// A small sliding-window limit per caller. In memory, so each server instance
// counts on its own: enough to slow a script down, not a hard guarantee. The
// Supabase setup in the recommendation has a shared counter
// (public.consume_rate_limit) that can replace this.

export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  private readonly max: number;
  private readonly windowMs: number;

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  /** Records one use and returns true, or returns false when over the limit. */
  consume(key: string, now: number = Date.now()): boolean {
    const since = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.prune(since);
    return true;
  }

  private prune(since: number) {
    for (const [key, times] of this.hits) {
      if (times.every((t) => t <= since)) this.hits.delete(key);
    }
  }
}
