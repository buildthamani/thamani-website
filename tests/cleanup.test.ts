import { test } from "node:test";
import assert from "node:assert/strict";
import { getCleanupStore, retentionCutoff, runCleanup } from "../src/lib/waitlist/cleanup.ts";
import { handleWaitlistCron } from "../src/lib/waitlist/cron.ts";
import type { JobResult } from "../src/lib/waitlist/jobs.ts";
import { SupabaseWaitlistStore } from "../src/lib/waitlist/supabase.ts";

const NOW = new Date("2026-12-24T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (d: number) => new Date(NOW.getTime() - d * DAY).toISOString();

interface Row {
  id: number;
  email: string;
  unsubscribed_at: string | null;
  ready_sent_at: string | null;
}

/**
 * A stand-in for PostgREST's DELETE on waitlist_signups: applies the
 * `unsubscribed_at=lte.<timestamp>` filter to the rows and answers like PostgREST
 * does with Prefer: count=exact, return=minimal (204, Content-Range "*\/n").
 */
function fakeSupabase(rows: Row[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url: String(input), init });
    assert.equal(url.pathname, "/rest/v1/waitlist_signups");
    assert.equal(init.method, "DELETE");
    const entries = [...url.searchParams.entries()];
    assert.equal(entries.length, 1, "one filter per delete");
    const [column, filter] = entries[0];
    assert.equal(column, "unsubscribed_at", "only unsubscribed people are deleted");
    const match = /^lte\.(.+)$/.exec(filter);
    assert.ok(match, "deletes at or before the cutoff");
    const cutoff = new Date(match[1]).getTime();
    const doomed = rows.filter((r) => {
      const at = r.unsubscribed_at;
      return at !== null && new Date(at).getTime() <= cutoff;
    });
    for (const r of doomed) rows.splice(rows.indexOf(r), 1);
    return new Response(null, { status: 204, headers: { "Content-Range": `*/${doomed.length}` } });
  }) as typeof fetch;
  return { impl, calls };
}

function row(id: number, unsubscribed_at: string | null, ready_sent_at: string | null): Row {
  return { id, email: `person${id}@gmail.com`, unsubscribed_at, ready_sent_at };
}

test("cleanup cutoff is exactly 30 days before now", () => {
  assert.equal(retentionCutoff(NOW).toISOString(), "2026-11-24T06:00:00.000Z");
});

test("cleanup: 30 days after unsubscribing, deleted; 29 days, kept", async () => {
  const rows = [
    row(1, daysAgo(29), null),
    row(2, daysAgo(29.99), null),
    row(3, daysAgo(30), null), // exactly 30 days
    row(4, daysAgo(31), null),
    row(5, daysAgo(400), null),
  ];
  const { impl } = fakeSupabase(rows);
  const result = await runCleanup(new SupabaseWaitlistStore("https://x.supabase.co", "k", impl), { now: NOW });
  assert.deepEqual(result, { unsubscribed: 3 });
  assert.deepEqual(rows.map((r) => r.id), [1, 2]);
});

test("cleanup keeps everyone still subscribed, also after email 3, and recent unsubscribes", async () => {
  const rows = [
    row(1, null, null), // subscribed, no email 3: stays
    row(2, daysAgo(1), null), // just unsubscribed
    row(3, null, daysAgo(31)), // email 3 long ago, still subscribed: stays
    row(4, null, daysAgo(400)), // same, a year on
    row(5, daysAgo(10), daysAgo(20)), // unsubscribed recently after email 3
    row(6, daysAgo(31), daysAgo(45)), // unsubscribed long ago after email 3: goes
  ];
  const { impl } = fakeSupabase(rows);
  const result = await runCleanup(new SupabaseWaitlistStore("https://x.supabase.co", "k", impl), { now: NOW });
  assert.deepEqual(result, { unsubscribed: 1 });
  assert.deepEqual(rows.map((r) => r.id), [1, 2, 3, 4, 5]);
});

test("cleanup deletes through the REST API, asking for a count and no rows back", async () => {
  const { impl, calls } = fakeSupabase([]);
  await runCleanup(new SupabaseWaitlistStore("https://x.supabase.co", "sb_secret_k", impl), { now: NOW });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/waitlist_signups?unsubscribed_at=lte.2026-11-24T06%3A00%3A00.000Z");
  for (const c of calls) {
    const headers = c.init.headers as Record<string, string>;
    assert.equal(headers.Prefer, "return=minimal, count=exact");
    assert.equal(headers.apikey, "sb_secret_k");
  }
});

test("cleanup store needs only the Supabase settings, and names (not values) what's missing", () => {
  assert.throws(() => getCleanupStore({}), /SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY/);
  assert.throws(() => getCleanupStore({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "REPLACE_ME" }), /SERVICE_ROLE_KEY/);
  assert.ok(getCleanupStore({ SUPABASE_URL: "https://x.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: "k" }));
});

const CRON_ENV = { CRON_SECRET: "cron", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" };
const cronRequest = (auth = "Bearer cron") => new Request("https://www.thamani.app/api/waitlist/cron", { headers: { authorization: auth } });

async function quietly<T>(fn: (logged: unknown[]) => Promise<T>): Promise<T> {
  const logged: unknown[] = [];
  const original = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...args: unknown[]) => void logged.push(...args);
  try {
    return await fn(logged);
  } finally {
    Object.assign(console, original);
  }
}

test("cron: the cleanup runs whatever WAITLIST_FORM and WAITLIST_LAUNCHED say, and logs counts only", async () => {
  for (const extra of [
    { WAITLIST_FORM: "off" },
    { WAITLIST_FORM: "stand-in" },
    {},
    { WAITLIST_FORM: "off", WAITLIST_LAUNCHED: "on" },
    { WAITLIST_FORM: "supabase", WAITLIST_LAUNCHED: "on" },
  ]) {
    const rows = [row(1, daysAgo(30), null), row(2, null, daysAgo(31)), row(3, null, null)];
    const { impl } = fakeSupabase(rows);
    let jobRan = false;
    const runJob = async () => {
      jobRan = true;
      return { welcome: { sent: 0, failed: 0 }, setup: { sent: 0, failed: 0, on: false }, stoppedEarly: false, launched: true } as JobResult;
    };
    const { res, logged } = await quietly(async (logged) => ({
      res: await handleWaitlistCron(cronRequest(), { env: { ...CRON_ENV, ...extra }, fetchImpl: impl, now: NOW, runJob }),
      logged,
    }));
    assert.equal(res.status, 200, JSON.stringify(extra));
    const body = await res.json();
    assert.deepEqual(body.cleanup, { unsubscribed: 1 });
    assert.deepEqual(rows.map((r) => r.id), [2, 3], "subscribed people stay, with or without email 3");
    assert.equal(jobRan, extra.WAITLIST_FORM === "supabase", "emails only when the real waitlist is on");
    assert.ok(!JSON.stringify([body, logged]).includes("gmail"), "no address answered or logged");
    assert.match(String(logged[0]), /^Waitlist cleanup deleted 1 unsubscribed$/);
  }
});

test("cron: needs the secret; a failed cleanup answers 500 without details, and emails still go", async () => {
  const { impl, calls } = fakeSupabase([]);
  assert.equal((await handleWaitlistCron(cronRequest("Bearer wrong"), { env: CRON_ENV, fetchImpl: impl })).status, 401);
  assert.equal(calls.length, 0);

  const failing = (async () => new Response("person1@gmail.com", { status: 403 })) as typeof fetch;
  let jobRan = false;
  const runJob = async () => {
    jobRan = true;
    return { welcome: { sent: 1, failed: 0 }, setup: { sent: 0, failed: 0, on: false }, stoppedEarly: false, launched: false } as JobResult;
  };
  const { res, logged } = await quietly(async (logged) => ({
    res: await handleWaitlistCron(cronRequest(), { env: { ...CRON_ENV, WAITLIST_FORM: "supabase" }, fetchImpl: failing, runJob }),
    logged,
  }));
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.deepEqual(body.cleanup, { error: "cleanup failed" });
  assert.equal(body.sending.welcome.sent, 1);
  assert.ok(jobRan);
  assert.ok(!JSON.stringify([body, logged]).includes("gmail"));
});
