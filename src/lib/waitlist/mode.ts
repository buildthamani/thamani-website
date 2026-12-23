// The waitlist switch: the WAITLIST_FORM environment variable (server only).
//
//   off       Everything that leads to the waitlist is hidden, and the API saves nothing.
//   stand-in  The form works and keeps emails in server memory only (lost on
//             restart). No email is sent. For previews and demos.
//   supabase  The real list: emails are saved to Supabase and the welcome email
//             is sent with Resend. Needs the env vars listed in config.ts.
//
// Unset: "off" on the live site (VERCEL_ENV=production), "stand-in" everywhere
// else. Preview deployments never use "supabase", whatever the variable says,
// so no real email is saved or sent from a preview. The page is built ahead
// of time, so redeploy after changing the variable.

export type WaitlistMode = "off" | "stand-in" | "supabase";

export function getWaitlistMode(env: Record<string, string | undefined> = process.env): WaitlistMode {
  const value = env.WAITLIST_FORM?.trim().toLowerCase();
  const isPreview = env.VERCEL_ENV === "preview";
  if (value === "supabase") return isPreview ? "stand-in" : "supabase";
  if (value === "off" || value === "stand-in") return value;
  return env.VERCEL_ENV === "production" ? "off" : "stand-in";
}
