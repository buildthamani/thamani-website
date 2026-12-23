// POST /api/unsubscribe: the page's one button and the one-click
// List-Unsubscribe-Post request (RFC 8058) both land here. GET only
// redirects to the page, so link scanners that open URLs unsubscribe nobody.
//
// Unsubscribing works whenever the real settings exist, even with the form
// switched off, so nobody who was emailed is ever stuck on the list.

import type { WaitlistStore } from "./store.ts";
import { verifyUnsubscribeToken } from "./unsubscribe.ts";

export interface UnsubscribeDeps {
  /** Throws if the real waitlist isn't set up. */
  getStore: () => { store: WaitlistStore; secret: string };
}

async function readToken(request: Request): Promise<{ token: string | null; oneClick: boolean }> {
  const url = new URL(request.url);
  let token = url.searchParams.get("t");
  let oneClick = false;
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
      const form = await request.formData();
      oneClick = form.get("List-Unsubscribe") === "One-Click";
      const fromForm = form.get("t");
      if (typeof fromForm === "string" && fromForm) token = fromForm;
    }
  } catch {
    // An unreadable body is treated as a plain button press.
  }
  return { token, oneClick };
}

export function createUnsubscribeHandlers({ getStore }: UnsubscribeDeps) {
  const redirect = (request: Request, query: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: new URL(`/unsubscribe?${query}`, request.url).toString(), "Cache-Control": "no-store" },
    });

  async function POST(request: Request): Promise<Response> {
    const { token, oneClick } = await readToken(request);
    try {
      const { store, secret } = getStore();
      const id = verifyUnsubscribeToken(token, secret);
      if (id === null) return oneClick ? new Response(null, { status: 400 }) : redirect(request, "invalid=1");
      await store.unsubscribe(id);
      return oneClick ? new Response(null, { status: 200 }) : redirect(request, "done=1");
    } catch {
      return oneClick ? new Response(null, { status: 503 }) : redirect(request, "error=1");
    }
  }

  function GET(request: Request): Response {
    const token = new URL(request.url).searchParams.get("t") ?? "";
    return redirect(request, `t=${encodeURIComponent(token)}`);
  }

  return { POST, GET };
}
