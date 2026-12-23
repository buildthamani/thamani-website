// Where waitlist emails are kept: the interface, and the in-memory stand-in
// used on previews (WAITLIST_FORM=stand-in). The real store is supabase.ts.
//
// Emails are private: never log them, never return the list from any route,
// never send them to analytics, never put them in an error message.

export type AddResult = { result: "added"; id: number } | { result: "exists" };

export interface Signup {
  id: number;
  email: string;
}

export interface WaitlistStore {
  /** Saves a normalized email; "exists" if it is already on the list (on conflict do nothing). */
  add(email: string): Promise<AddResult>;
  /** Sets unsubscribed_at if it isn't set yet. */
  unsubscribe(id: number): Promise<void>;
}

/** What the daily job and the launch script need on top of saving. */
export interface WaitlistSendingStore extends WaitlistStore {
  /** Not unsubscribed, welcome not sent, joined before `before`. Oldest first. */
  dueWelcome(before: Date, limit: number): Promise<Signup[]>;
  /** Not unsubscribed, welcome sent, setup email not sent, joined before `before`. */
  dueSetup(before: Date, limit: number): Promise<Signup[]>;
  /** Not unsubscribed, ready email not sent. */
  dueReady(limit: number): Promise<Signup[]>;
  markSent(id: number, column: "welcome_sent_at" | "setup_sent_at" | "ready_sent_at"): Promise<void>;
}

export class MemoryWaitlistStore implements WaitlistStore {
  private readonly emails = new Map<string, number>();
  private nextId = 1;

  async add(email: string): Promise<AddResult> {
    if (this.emails.has(email)) return { result: "exists" };
    const id = this.nextId++;
    this.emails.set(email, id);
    return { result: "added", id };
  }

  async unsubscribe(): Promise<void> {}
}

export class WaitlistStoreUnavailableError extends Error {
  constructor() {
    super("The waitlist is switched off or not set up");
    this.name = "WaitlistStoreUnavailableError";
  }
}

const globalForStore = globalThis as unknown as { __thamaniWaitlist?: MemoryWaitlistStore };

export function getMemoryStore(): MemoryWaitlistStore {
  globalForStore.__thamaniWaitlist ??= new MemoryWaitlistStore();
  return globalForStore.__thamaniWaitlist;
}
