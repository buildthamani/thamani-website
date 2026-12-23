// The waitlist API, kept free of Next.js imports so it can be tested with
// `node --test`. Nothing here logs or returns an email address.

import type { Backend } from "./backend.ts";
import { isValidEmail, normalizeEmail } from "./email.ts";

export type WaitlistStatus = "joined" | "already" | "invalid" | "rate_limited" | "error";

export interface HandlerDeps {
  getBackend: () => Backend;
  /** Runs work after the response is sent (Next's `after`). Defaults to fire-and-forget. */
  defer?: (task: () => Promise<void>) => void;
}

const json = (status: WaitlistStatus, code: number) =>
  Response.json({ status }, { status: code, headers: { "Cache-Control": "no-store" } });

export function callerAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

async function readBody(request: Request): Promise<{ email: string; honeypot: string } | null> {
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      return {
        email: typeof body.email === "string" ? body.email : "",
        honeypot: typeof body.company === "string" ? body.company : "",
      };
    }
    const form = await request.formData();
    return {
      email: String(form.get("email") ?? ""),
      honeypot: String(form.get("company") ?? ""),
    };
  } catch {
    return null;
  }
}

export function createWaitlistHandler({ getBackend, defer = (task) => void task() }: HandlerDeps) {
  return async function POST(request: Request): Promise<Response> {
    const response = await handle(request);
    // A plain form post (before the page's script has loaded) goes back to the
    // iPhone section rather than showing JSON. The email is not put in the URL.
    const isJson = (request.headers.get("content-type") ?? "").includes("application/json");
    if (isJson) return response;
    return new Response(null, { status: 303, headers: { Location: new URL("/#iphone", request.url).toString() } });
  };

  async function handle(request: Request): Promise<Response> {
    try {
      const backend = getBackend();
      if (!(await backend.limiter.consume(callerAddress(request)))) return json("rate_limited", 429);

      const body = await readBody(request);
      if (!body) return json("invalid", 400);

      // Bots fill the hidden field. Answer as if it worked and keep nothing.
      if (body.honeypot.trim() !== "") return json("joined", 201);

      if (!isValidEmail(body.email)) return json("invalid", 400);

      const email = normalizeEmail(body.email);
      const saved = await backend.store.add(email);
      if (saved.result === "exists") return json("already", 200);

      const { firstEmail } = backend;
      if (firstEmail) {
        // Before launch, a failed welcome is retried by the daily job
        // (welcome_sent_at stays empty). After launch, a failed email 3 is
        // picked up by the next run of scripts/send-ready-email.ts.
        defer(() => firstEmail({ id: saved.id, email, round: saved.round }).catch(() => {}));
      }
      return json("joined", 201);
    } catch {
      // Deliberately not logging the error: it could carry the address.
      return json("error", 503);
    }
  }
}
