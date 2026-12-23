import { test } from "node:test";
import assert from "node:assert/strict";
import { readWaitlistConfig, type WaitlistConfig } from "../src/lib/waitlist/config.ts";
import { SupabaseRateLimiter, SupabaseWaitlistStore } from "../src/lib/waitlist/supabase.ts";
import { MailerError, ResendMailer, type Mailer, type OutgoingEmail } from "../src/lib/waitlist/mailer.ts";
import { readyEmail, renderEmail, setupEmail, welcomeEmail } from "../src/lib/waitlist/emails.ts";
import { createUnsubscribeToken, verifyUnsubscribeToken } from "../src/lib/waitlist/unsubscribe.ts";
import { createUnsubscribeHandlers } from "../src/lib/waitlist/unsubscribe-handler.ts";
import { runDailyJob } from "../src/lib/waitlist/jobs.ts";
import type { Signup, WaitlistSendingStore } from "../src/lib/waitlist/store.ts";

const SECRET = "test-secret-test-secret-test-secret-1234";
const ENV = {
  SUPABASE_URL: "https://example.supabase.co/",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
  RESEND_API_KEY: "re_key",
  WAITLIST_UNSUBSCRIBE_SECRET: SECRET,
  WAITLIST_EMAIL_FROM_ADDRESS: "eric@thamani.app",
  WAITLIST_EMAIL_REPLY_TO: "hello@thamani.app",
};

type Call = { url: string; init: RequestInit };
function fakeFetch(respond: (call: Call) => Response) {
  const calls: Call[] = [];
  const impl = (async (url: string | URL, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  return { impl, calls };
}

test("config: names what is missing, never values; refuses placeholders", () => {
  assert.throws(() => readWaitlistConfig({}), /SUPABASE_URL.*RESEND_API_KEY/);
  assert.throws(
    () => readWaitlistConfig({ ...ENV, WAITLIST_EMAIL_FROM_ADDRESS: "REPLACE_ME@thamani.app" }),
    /WAITLIST_EMAIL_FROM_ADDRESS/,
  );
  assert.throws(() => readWaitlistConfig({ ...ENV, WAITLIST_UNSUBSCRIBE_SECRET: "short" }), /32 characters/);
  const c = readWaitlistConfig(ENV);
  assert.equal(c.from, "Eric at Thamani <eric@thamani.app>");
  assert.equal(c.supabaseUrl, "https://example.supabase.co");
  assert.equal(c.siteUrl, "https://www.thamani.app");
  assert.equal(c.setupEmailOn, false, "email 2 is off unless switched on");
  assert.equal(c.dailySendCap, 80);
});

test("supabase store joins through waitlist_join, with the email only in the body", async () => {
  let rows: { outcome: string; signup_id: number | null; round: number | null }[] = [
    { outcome: "added", signup_id: 7, round: 0 },
  ];
  const { impl, calls } = fakeFetch(() => Response.json(rows));
  const store = new SupabaseWaitlistStore("https://x.supabase.co", "k", impl);

  assert.deepEqual(await store.add("a@gmail.com"), { result: "added", id: 7, round: 0 });
  const join = calls[0];
  assert.equal(join.url, "https://x.supabase.co/rest/v1/rpc/waitlist_join");
  assert.equal(join.init.method, "POST");
  assert.equal(join.init.body, JSON.stringify({ p_email: "a@gmail.com" }));
  assert.ok(!join.url.includes("gmail"), "the address never goes in the URL");

  // Had unsubscribed: resubscribed, and reported the same as a new signup.
  rows = [{ outcome: "rejoined", signup_id: 7, round: 1 }];
  assert.deepEqual(await store.add("a@gmail.com"), { result: "added", id: 7, round: 1 });

  // Still subscribed.
  rows = [{ outcome: "exists", signup_id: null, round: null }];
  assert.deepEqual(await store.add("a@gmail.com"), { result: "exists" });
});

test("supabase store: due queries always skip unsubscribed people", async () => {
  const { impl, calls } = fakeFetch(() => Response.json([]));
  const store = new SupabaseWaitlistStore("https://x.supabase.co", "k", impl);
  await store.dueWelcome(new Date("2026-12-23T00:00:00Z"), 10);
  await store.dueSetup(new Date("2026-12-20T00:00:00Z"), 10);
  await store.dueReady(10);
  for (const c of calls) assert.match(c.url, /unsubscribed_at=is\.null/);
  assert.match(calls[0].url, /select=id,email,round:welcome_round/);
  assert.match(calls[1].url, /welcome_sent_at=not\.is\.null&setup_sent_at=is\.null/);
});

test("supabase errors never carry the response body", async () => {
  const { impl } = fakeFetch(() => new Response("duplicate a@gmail.com", { status: 500 }));
  const store = new SupabaseWaitlistStore("https://x.supabase.co", "k", impl);
  await assert.rejects(store.add("a@gmail.com"), (e: Error) => !e.message.includes("gmail"));
});

test("rate limit uses consume_rate_limit", async () => {
  const { impl, calls } = fakeFetch(() => Response.json(false));
  const limiter = new SupabaseRateLimiter("https://x.supabase.co", "k", 5, 600, impl);
  assert.equal(await limiter.consume("waitlist-join:abc"), false);
  assert.equal(calls[0].url, "https://x.supabase.co/rest/v1/rpc/consume_rate_limit");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { p_key: "waitlist-join:abc", p_window_seconds: 600, p_max: 5 });
});

test("unsubscribe tokens name the row id, not the email, and can't be forged", () => {
  const token = createUnsubscribeToken(42, SECRET);
  assert.match(token, /^42\./);
  assert.equal(verifyUnsubscribeToken(token, SECRET), 42);
  assert.equal(verifyUnsubscribeToken(token.replace(/^42/, "43"), SECRET), null);
  assert.equal(verifyUnsubscribeToken(token, SECRET + "x"), null);
  assert.equal(verifyUnsubscribeToken("nonsense", SECRET), null);
  assert.equal(verifyUnsubscribeToken(null, SECRET), null);
});

test("emails use the draft's exact words, an unsubscribe link and one-click headers", () => {
  const r = renderEmail(welcomeEmail, "https://www.thamani.app", createUnsubscribeToken(5, SECRET));
  assert.equal(r.subject, "You are on the Thamani iPhone list");
  assert.ok(r.text.includes("Thank you for joining the waitlist. Thamani is coming soon to iPhone"));
  assert.ok(r.text.includes("Regards,\nEric\nThamani"));
  assert.ok(r.html.includes("Here is what happens next."), "preview line");
  assert.match(r.text, /Unsubscribe: https:\/\/www\.thamani\.app\/unsubscribe\?t=5\./);
  assert.match(r.headers["List-Unsubscribe"], /^<https:\/\/www\.thamani\.app\/api\/unsubscribe\?t=5\..+>$/);
  assert.equal(r.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

  assert.equal(setupEmail.subject, "How Thamani will work on your iPhone");

  const without = renderEmail(
    readyEmail({ appStoreUrl: "https://apps.apple.com/x", setupGuideUrl: "https://www.thamani.app/guide" }),
    "https://www.thamani.app",
    "1.x",
  );
  assert.ok(without.text.includes("First, install the app: https://apps.apple.com/x"));
  assert.equal(without.text.includes("14 days"), false, "free days only when they work");
  const withDays = renderEmail(
    readyEmail({ appStoreUrl: "https://a", setupGuideUrl: "https://b", freeDaysTerms: "Then KES 299 a month." }),
    "https://www.thamani.app",
    "1.x",
  );
  assert.ok(withDays.text.includes("You can use Thamani free for up to 14 days. Then KES 299 a month."));
});

test("resend mailer sends from Eric at Thamani with reply-to, headers and an idempotency key", async () => {
  const { impl, calls } = fakeFetch(() => Response.json({ id: "x" }));
  const mailer = new ResendMailer("re_key", "Eric at Thamani <eric@thamani.app>", "hello@thamani.app", impl);
  await mailer.send({ to: "a@gmail.com", subject: "s", text: "t", html: "h", headers: { A: "b" }, idempotencyKey: "k1" });
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal((calls[0].init.headers as Record<string, string>)["Idempotency-Key"], "k1");
  assert.deepEqual(body.to, ["a@gmail.com"]);
  assert.equal(body.from, "Eric at Thamani <eric@thamani.app>");
  assert.equal(body.reply_to, "hello@thamani.app");

  const failing = new ResendMailer("k", "f", "r", fakeFetch(() => new Response("a@gmail.com", { status: 429 })).impl);
  await assert.rejects(failing.send({ to: "a@gmail.com", subject: "", text: "", html: "", headers: {}, idempotencyKey: "" }), (e: Error) =>
    e instanceof MailerError && e.status === 429 && !e.message.includes("gmail"),
  );
});

class FakeStore implements WaitlistSendingStore {
  welcome: Signup[] = [];
  setup: Signup[] = [];
  marked: string[] = [];
  setupBefore?: Date;
  async add() {
    return { result: "exists" as const };
  }
  async unsubscribe() {}
  async dueWelcome(_b: Date, limit: number) {
    return this.welcome.slice(0, limit);
  }
  async dueSetup(before: Date, limit: number) {
    this.setupBefore = before;
    return this.setup.slice(0, limit);
  }
  async dueReady() {
    return [];
  }
  async markSent(id: number, column: string) {
    this.marked.push(`${column}:${id}`);
  }
}

function sendingWith(store: FakeStore, mailer: Mailer, overrides: Partial<WaitlistConfig> = {}) {
  return { store, mailer, config: { ...readWaitlistConfig(ENV), ...overrides } };
}

test("daily job retries welcomes, and sends email 2 only when switched on", async () => {
  const sent: OutgoingEmail[] = [];
  const mailer: Mailer = { send: async (e) => void sent.push(e) };
  const noSleep = { sleep: async () => {}, now: new Date("2026-12-23T06:00:00Z") };

  const store = new FakeStore();
  store.welcome = [{ id: 1, email: "a@gmail.com" }];
  store.setup = [{ id: 2, email: "b@gmail.com" }];
  const off = await runDailyJob(sendingWith(store, mailer), noSleep);
  assert.deepEqual(off.welcome, { sent: 1, failed: 0 });
  assert.equal(off.setup.sent, 0);
  assert.deepEqual(store.marked, ["welcome_sent_at:1"]);
  assert.equal(sent[0].idempotencyKey, "waitlist-welcome-1");

  // Someone who rejoined after unsubscribing gets a new key, so Resend doesn't drop it as a repeat.
  const rejoined = new FakeStore();
  rejoined.welcome = [{ id: 1, email: "a@gmail.com", round: 1 }];
  await runDailyJob(sendingWith(rejoined, mailer), noSleep);
  assert.equal(sent.at(-1)?.idempotencyKey, "waitlist-welcome-1-1");
  assert.deepEqual(rejoined.marked, ["welcome_sent_at:1"]);
  sent.length = 0;

  const store2 = new FakeStore();
  store2.setup = [{ id: 2, email: "b@gmail.com" }];
  const on = await runDailyJob(sendingWith(store2, mailer, { setupEmailOn: true }), noSleep);
  assert.equal(on.setup.sent, 1);
  assert.equal(store2.setupBefore?.toISOString(), "2026-12-20T06:00:00.000Z", "3 days after joining");
  assert.equal(sent.at(-1)?.subject, "How Thamani will work on your iPhone");
});

test("daily job stops at Resend's limit and respects the cap", async () => {
  let n = 0;
  const mailer: Mailer = {
    send: async () => {
      n++;
      if (n === 2) throw new MailerError(429);
    },
  };
  const store = new FakeStore();
  store.welcome = [1, 2, 3, 4].map((id) => ({ id, email: `${id}@gmail.com` }));
  const r = await runDailyJob(sendingWith(store, mailer), { sleep: async () => {} });
  assert.equal(r.stoppedEarly, true);
  assert.deepEqual(r.welcome, { sent: 1, failed: 1 });

  const capped = new FakeStore();
  capped.welcome = [1, 2, 3].map((id) => ({ id, email: `${id}@gmail.com` }));
  const r2 = await runDailyJob(sendingWith(capped, { send: async () => {} }, { dailySendCap: 2 }), { sleep: async () => {} });
  assert.equal(r2.welcome.sent, 2);
});

test("unsubscribe: the button and one-click both work; GET only redirects", async () => {
  const unsubscribed: number[] = [];
  const store = { add: async () => ({ result: "exists" as const }), unsubscribe: async (id: number) => void unsubscribed.push(id) };
  const { POST, GET } = createUnsubscribeHandlers({ getStore: () => ({ store, secret: SECRET }) });
  const token = createUnsubscribeToken(9, SECRET);

  const button = await POST(
    new Request("https://www.thamani.app/api/unsubscribe", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ t: token }),
    }),
  );
  assert.equal(button.status, 303);
  assert.equal(button.headers.get("location"), "https://www.thamani.app/unsubscribe?done=1");

  const oneClick = await POST(
    new Request(`https://www.thamani.app/api/unsubscribe?t=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
  );
  assert.equal(oneClick.status, 200);
  assert.deepEqual(unsubscribed, [9, 9]);

  const forged = await POST(
    new Request("https://www.thamani.app/api/unsubscribe?t=9.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
  );
  assert.equal(forged.status, 400);

  const get = GET(new Request(`https://www.thamani.app/api/unsubscribe?t=${encodeURIComponent(token)}`));
  assert.equal(get.status, 303);
  assert.match(String(get.headers.get("location")), /\/unsubscribe\?t=9\./);
  assert.deepEqual(unsubscribed, [9, 9], "GET unsubscribes nobody");
});
