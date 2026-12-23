import type { WaitlistMode } from "./mode.ts";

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
    super("The waitlist is switched off");
    this.name = "WaitlistStoreUnavailableError";
  }
}

const globalForStore = globalThis as unknown as { __thamaniWaitlist?: WaitlistStore };

/** The store for the current switch setting (see mode.ts). "off" saves nothing. */
export function getWaitlistStore(mode: WaitlistMode): WaitlistStore {
  if (mode !== "stand-in") throw new WaitlistStoreUnavailableError();
  globalForStore.__thamaniWaitlist ??= new MemoryWaitlistStore();
  return globalForStore.__thamaniWaitlist;
}
