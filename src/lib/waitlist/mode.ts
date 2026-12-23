// The waitlist switch: the WAITLIST_FORM environment variable (server only).
//
//   off       The iPhone section shows without the form, and the API saves nothing.
//   stand-in  The form works and keeps emails in server memory only (lost on
//             restart, nothing sent). For previews and demos.
//
// Unset: "off" on the live site (VERCEL_ENV=production), "stand-in" everywhere
// else. The page is built ahead of time, so redeploy after changing it.
// A real store becomes a third value once Eric agrees where emails are kept.

export type WaitlistMode = "off" | "stand-in";

export function getWaitlistMode(env: Record<string, string | undefined> = process.env): WaitlistMode {
  const value = env.WAITLIST_FORM?.trim().toLowerCase();
  if (value === "off" || value === "stand-in") return value;
  return env.VERCEL_ENV === "production" ? "off" : "stand-in";
}
