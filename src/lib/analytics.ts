import { track } from "@vercel/analytics";

// Custom events on the site's existing Vercel Web Analytics.
// Never pass an email address, or anything typed into the form, to these.

export type PlayTapLocation =
  | "nav"
  | "menu"
  | "hero"
  | "floating"
  | "iphone_section"
  | "free_days"
  | "closing"
  | "footer";

/** A tap on any Google Play link. */
export function trackPlayTap(location: PlayTapLocation) {
  track("google_play_tap", { location });
}

/** Call only after the server confirms the email was saved to the list. */
export function trackWaitlistJoin() {
  track("waitlist_join");
}
