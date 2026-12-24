// TEMPORARY: removed with src/lib/waitlist/dry-run.ts in the follow-up PR.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DRY_RUN_RECIPIENT, runDryRun } from "../src/lib/waitlist/dry-run.ts";

const ENV = {
  VERCEL_ENV: "production",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "sb_secret_dryrunvalue",
  RESEND_API_KEY: "re_dryrunvalue",
  WAITLIST_UNSUBSCRIBE_SECRET: "dryrun-secret-dryrun-secret-dryrun-1234",
  WAITLIST_EMAIL_FROM_ADDRESS: "anne@thamani.app",
  WAITLIST_EMAIL_REPLY_TO: "anne@thamani.app",
  CRON_SECRET: "cron-dryrunvalue",
};

type Call = { url: string; method: string; headers: Record<string, string>; body?: string };

function fake(respond: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    const c: Call = {
      url: String(url),
      method: init?.method ?? "GET",
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body as string | undefined,
    };
    calls.push(c);
    return respond(c);
  }) as typeof fetch;
  return { impl, calls };
}

function happy(c: Call): Response {
  if (c.url.startsWith("https://api.resend.com")) return Response.json({ id: "x" });
  if (c.method === "POST") return Response.json([{ id: 9 }], { status: 201 });
  if (c.method === "DELETE") return new Response(null, { status: 204 });
  return Response.json([]);
}

const VALUES = Object.values(ENV).filter((v) => v !== "production");

test("dry run: inserts, deletes and confirms the test row, sends only to Resend's test inbox", async () => {
  const { impl, calls } = fake(happy);
  const report = await runDryRun(ENV, impl);

  assert.equal(report.configReads, true);
  assert.equal(report.supabaseKeyIsSbSecret, true);
  assert.equal(report.waitlistFormUnset, true);
  assert.equal(report.modeIsOff, true);
  assert.ok(Object.values(report.set).every(Boolean));
  assert.equal(report.insertStatus, 201);
  assert.equal(report.deleteStatus, 204);
  assert.equal(report.testRowGone, true);
  assert.equal(report.resendStatus, 200);

  const del = calls.find((c) => c.method === "DELETE")!;
  assert.match(del.url, /waitlist_signups\?id=eq\.9$/);
  for (const c of calls.filter((c) => c.url.includes("supabase.co"))) {
    assert.ok(!("Authorization" in c.headers), "sb_secret_ key on apikey only");
  }
  const sends = calls.filter((c) => c.url.startsWith("https://api.resend.com"));
  assert.equal(sends.length, 1);
  assert.deepEqual(JSON.parse(sends[0].body!).to, [DRY_RUN_RECIPIENT]);
  assert.equal(DRY_RUN_RECIPIENT, "delivered@resend.dev");

  const text = JSON.stringify(report);
  for (const v of VALUES) assert.ok(!text.includes(v), "no setting value in the report");
  assert.ok(!text.includes("@"), "no address in the report");
});

test("dry run: the test row is still deleted when the insert fails or the network drops", async () => {
  for (const failure of ["status", "throw"] as const) {
    const { impl, calls } = fake((c) => {
      if (c.method === "POST" && c.url.includes("supabase.co")) {
        if (failure === "throw") throw new Error("network");
        return new Response("boom", { status: 500 });
      }
      return happy(c);
    });
    const report = await runDryRun(ENV, impl);
    const del = calls.find((c) => c.method === "DELETE");
    assert.ok(del, `delete runs after insert ${failure}`);
    assert.match(del!.url, /email=eq\.dryrun-/);
    assert.equal(report.testRowGone, true);
    assert.equal(report.insertStatus, failure === "status" ? 500 : null);
  }
});

test("dry run: missing settings stop before any request, and only names are reported", async () => {
  const { impl, calls } = fake(happy);
  const report = await runDryRun({ VERCEL_ENV: "production" }, impl);
  assert.equal(report.configReads, false);
  assert.equal(report.set.RESEND_API_KEY, false);
  assert.equal(calls.length, 0);
});

test("dry run: a Resend refusal reports only its status", async () => {
  const { impl } = fake((c) =>
    c.url.startsWith("https://api.resend.com")
      ? new Response("domain anne@thamani.app not verified", { status: 403 })
      : happy(c),
  );
  const report = await runDryRun(ENV, impl);
  assert.equal(report.resendStatus, 403);
  assert.ok(!JSON.stringify(report).includes("@"));
});
