// Where waitlist emails are kept.
//
// STAND-IN ONLY. The list lives in this server's memory and is lost on every
// restart or deploy, and no email is sent. A real store (Supabase is the
// recommendation in the pull request) replaces `getWaitlistStore` once Eric
// agrees; nothing else needs to change.
//
// Emails are private: never log them, never return the list from any route,
// never send them to analytics.

export type AddResult = "added" | "exists";

export interface WaitlistStore {
  /** Saves a normalized email. Returns "exists" if it is already on the list. */
  add(email: string): Promise<AddResult>;
}

export class MemoryWaitlistStore implements WaitlistStore {
  private readonly emails = new Set<string>();

  async add(email: string): Promise<AddResult> {
    if (this.emails.has(email)) return "exists";
    this.emails.add(email);
    return "added";
  }
}

export class WaitlistStoreUnavailableError extends Error {
  constructor() {
    super("No waitlist store is set up for this environment");
    this.name = "WaitlistStoreUnavailableError";
  }
}

const globalForStore = globalThis as unknown as { __thamaniWaitlist?: WaitlistStore };

/**
 * The stand-in is never used on the live site: there it would tell people
 * they had joined while keeping nothing. Production gets an error, which the
 * form shows as "We couldn't add you just now".
 */
export function getWaitlistStore(env: Record<string, string | undefined> = process.env): WaitlistStore {
  if (env.VERCEL_ENV === "production") throw new WaitlistStoreUnavailableError();
  globalForStore.__thamaniWaitlist ??= new MemoryWaitlistStore();
  return globalForStore.__thamaniWaitlist;
}
