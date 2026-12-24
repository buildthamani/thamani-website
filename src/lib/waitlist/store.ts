// Where waitlist emails are kept: the interface, and the in-memory stand-in
// used on previews (WAITLIST_FORM=stand-in). The real store is supabase.ts.
//
// Emails are private: never log them, never return the list from any route,
// never send them to analytics, never put them in an error message.

/**
 * "added" covers a new signup and someone who had unsubscribed and joins
 * again (resubscribed). Both get the welcome email and the normal joined
 * message, so the response never shows that an address had unsubscribed.
 */
export type AddResult = { result: "added"; id: number; round: number } | { result: "exists" };

export interface Signup {
  id: number;
  email: string;
  /** Times the person rejoined after unsubscribing (0 for most). */
  round?: number;
  /** When email 1 went out (ISO), from the due queries; decides early joiners. */
  welcomeSentAt?: string | null;
}

export interface WaitlistStore {
  /**
   * Saves a normalized email (on conflict do nothing). If the address had
   * unsubscribed, resubscribes it. "exists" only if it is already on the
   * list and subscribed.
   */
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
  private readonly rows = new Map<string, { id: number; unsubscribed: boolean; round: number }>();
  private nextId = 1;

  async add(email: string): Promise<AddResult> {
    const row = this.rows.get(email);
    if (!row) {
      const id = this.nextId++;
      this.rows.set(email, { id, unsubscribed: false, round: 0 });
      return { result: "added", id, round: 0 };
    }
    if (!row.unsubscribed) return { result: "exists" };
    row.unsubscribed = false;
    row.round++;
    return { result: "added", id: row.id, round: row.round };
  }

  async unsubscribe(id: number): Promise<void> {
    for (const row of this.rows.values()) if (row.id === id) row.unsubscribed = true;
  }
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
