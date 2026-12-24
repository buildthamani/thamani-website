import { test } from "node:test";
import assert from "node:assert/strict";
import { readReadyInputs, readWaitlistConfig, type WaitlistConfig } from "../src/lib/waitlist/config.ts";
import { firstEmailSender, getBackend } from "../src/lib/waitlist/backend.ts";
import { createWaitlistHandler } from "../src/lib/waitlist/handler.ts";
import { SupabaseRateLimiter, SupabaseWaitlistStore, supabaseHeaders } from "../src/lib/waitlist/supabase.ts";
import { MailerError, ResendMailer, type Mailer, type OutgoingEmail } from "../src/lib/waitlist/mailer.ts";
import { readyEmail, renderEmail, storyEmail, welcomeEmail } from "../src/lib/waitlist/emails.ts";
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
  WAITLIST_EMAIL_FROM_ADDRESS: "anne@thamani.app",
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
  assert.equal(c.from, "Anne at Thamani <anne@thamani.app>");
  assert.equal(c.supabaseUrl, "https://example.supabase.co");
  assert.equal(c.siteUrl, "https://www.thamani.app");
  assert.equal(c.storyEmailDelayDays, 3, "email 2 three days after joining");
  assert.equal(c.storyStart, undefined, "no story start unless set");
  assert.equal(c.dailySendCap, 80);
  assert.equal(
    readWaitlistConfig({ ...ENV, WAITLIST_STORY_START: "2027-01-05T09:00:00Z" }).storyStart?.toISOString(),
    "2027-01-05T09:00:00.000Z",
  );
  assert.equal(readWaitlistConfig({ ...ENV, WAITLIST_STORY_START: "soon" }).storyStart, undefined, "invalid: unset");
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
  assert.match(calls[0].url, /select=id,email,round:welcome_round,welcomeSentAt:welcome_sent_at/);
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

test("supabase: an sb_secret_ key goes on apikey only, a legacy JWT key keeps Bearer", async () => {
  const secret = "sb_secret_test";
  const { impl, calls } = fakeFetch(() => Response.json(true));
  await new SupabaseWaitlistStore("https://x.supabase.co", secret, impl).dueReady(1);
  await new SupabaseRateLimiter("https://x.supabase.co", secret, 5, 600, impl).consume("k");
  for (const c of calls) {
    const h = c.init.headers as Record<string, string>;
    assert.equal(h.apikey, secret);
    assert.ok(!("Authorization" in h), "no Bearer header with a new secret key");
  }
  const legacy = supabaseHeaders("eyJhbGciOi.legacy.jwt");
  assert.equal(legacy.apikey, "eyJhbGciOi.legacy.jwt");
  assert.equal(legacy.Authorization, "Bearer eyJhbGciOi.legacy.jwt");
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

const PS_LINES = {
  welcome:
    "PS: You're just a fog away from your financial goals. The fog is when pesa imeisha and you can't tell where it went. Thamani helps you clear it.",
  story: "PS: The fog is why that plan of yours keeps moving to next year. We can't wait to help you clear it.",
  ready: "PS: Remember the fog between you and your financial goals? Leo tunaanza kuiclear.",
};

test("emails have an unsubscribe link and one-click headers", () => {
  const r = renderEmail(welcomeEmail, "https://www.thamani.app", createUnsubscribeToken(5, SECRET));
  assert.equal(r.subject, "Welcome to Thamani");
  assert.ok(r.text.includes("Regards,\nAnne\nThamani"));
  assert.ok(r.text.includes(PS_LINES.welcome));
  assert.ok(r.html.includes("Here is what happens next."), "preview line");
  assert.match(r.text, /Unsubscribe: https:\/\/www\.thamani\.app\/unsubscribe\?t=5\./);
  assert.match(r.html, /<a href="https:\/\/www\.thamani\.app\/unsubscribe\?t=5\.[^"]+" style="color:#727472">Unsubscribe<\/a>/);
  assert.match(r.headers["List-Unsubscribe"], /^<https:\/\/www\.thamani\.app\/api\/unsubscribe\?t=5\..+>$/);
  assert.equal(r.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

function assertPsAfterSignOff(content: Parameters<typeof renderEmail>[0], ps: string) {
  const r = renderEmail(content, "https://www.thamani.app", "1.x");

  // Plain text: sign-off, then the PS as its own paragraph, then the unsubscribe link.
  const textSignOff = r.text.indexOf("Regards,\nAnne\nThamani");
  const textPs = r.text.indexOf(`\n\n${ps}\n\n`);
  const textUnsubscribe = r.text.indexOf("Unsubscribe: ");
  assert.ok(textSignOff >= 0, "text sign-off");
  assert.ok(textPs > textSignOff, "text PS after the sign-off");
  assert.ok(textUnsubscribe > textPs, "text PS before the unsubscribe link");
  assert.equal(r.text.split("PS:").length, 2, "one PS in the text");

  // HTML: the same order, with the PS in a paragraph of its own.
  const htmlSignOff = r.html.indexOf("Regards,<br>Anne<br>Thamani</p>");
  const htmlPs = r.html.indexOf(`<p style="margin:0 0 16px">${ps}</p>`);
  const htmlUnsubscribe = r.html.indexOf(">Unsubscribe</a>");
  assert.ok(htmlSignOff >= 0, "html sign-off");
  assert.ok(htmlPs > htmlSignOff, "html PS after the sign-off");
  assert.ok(htmlUnsubscribe > htmlPs, "html PS before the unsubscribe link");
  assert.equal(r.html.split("PS:").length, 2, "one PS in the html");
}

test("each email has its PS after the sign-off and before the unsubscribe link", () => {
  assertPsAfterSignOff(welcomeEmail, PS_LINES.welcome);
  assertPsAfterSignOff(storyEmail({ earlyJoiner: false }), PS_LINES.story);
  assertPsAfterSignOff(storyEmail({ earlyJoiner: true }), PS_LINES.story);
  assertPsAfterSignOff(readyEmail({ appStoreUrl: "https://apps.apple.com/x" }), PS_LINES.ready);
});

test("resend mailer sends from Anne at Thamani with reply-to, headers and an idempotency key", async () => {
  const { impl, calls } = fakeFetch(() => Response.json({ id: "x" }));
  const mailer = new ResendMailer("re_key", "Anne at Thamani <anne@thamani.app>", "hello@thamani.app", impl);
  await mailer.send({ to: "a@gmail.com", subject: "s", text: "t", html: "h", headers: { A: "b" }, idempotencyKey: "k1" });
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal((calls[0].init.headers as Record<string, string>)["Idempotency-Key"], "k1");
  assert.deepEqual(body.to, ["a@gmail.com"]);
  assert.equal(body.from, "Anne at Thamani <anne@thamani.app>");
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

test("daily job retries welcomes and sends email 2 (the story), with no switch needed", async () => {
  const sent: OutgoingEmail[] = [];
  const mailer: Mailer = { send: async (e) => void sent.push(e) };
  const noSleep = { sleep: async () => {}, now: new Date("2026-12-23T06:00:00Z") };

  const store = new FakeStore();
  store.welcome = [{ id: 1, email: "a@gmail.com" }];
  const welcomed = await runDailyJob(sendingWith(store, mailer), noSleep);
  assert.deepEqual(welcomed.welcome, { sent: 1, failed: 0 });
  assert.deepEqual(store.marked, ["welcome_sent_at:1"]);
  assert.equal(sent[0].idempotencyKey, "waitlist-welcome-1");
  assert.equal(sent[0].subject, "Welcome to Thamani");

  // Someone who rejoined after unsubscribing gets a new key, so Resend doesn't drop it as a repeat.
  const rejoined = new FakeStore();
  rejoined.welcome = [{ id: 1, email: "a@gmail.com", round: 1 }];
  await runDailyJob(sendingWith(rejoined, mailer), noSleep);
  assert.equal(sent.at(-1)?.idempotencyKey, "waitlist-welcome-1-1");
  assert.deepEqual(rejoined.marked, ["welcome_sent_at:1"]);
  sent.length = 0;

  const store2 = new FakeStore();
  store2.setup = [{ id: 2, email: "b@gmail.com" }];
  // WAITLIST_SETUP_EMAIL=off no longer holds email 2 back: it goes live with email 1.
  const on = await runDailyJob(sendingWith(store2, mailer, readWaitlistConfig({ ...ENV, WAITLIST_SETUP_EMAIL: "off" })), noSleep);
  assert.equal(on.setup.sent, 1);
  assert.equal(store2.setupBefore?.toISOString(), "2026-12-20T06:00:00.000Z", "3 days after joining");
  assert.equal(sent.at(-1)?.subject, "So where did the money go?");
  assert.equal(sent.at(-1)?.idempotencyKey, "waitlist-setup-2");
  assert.deepEqual(store2.marked, ["setup_sent_at:2"]);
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

// ---- Launch switch: WAITLIST_LAUNCHED ----

const READY = { READY_APP_STORE_URL: "https://apps.apple.com/app/thamani/id1" };

test("email 3 needs only the App Store link, not the setup guide or free-days settings", () => {
  assert.deepEqual(readReadyInputs({}), { ok: false, missing: ["READY_APP_STORE_URL"] });
  assert.deepEqual(readReadyInputs({ READY_APP_STORE_URL: "REPLACE_ME" }), { ok: false, missing: ["READY_APP_STORE_URL"] });
  assert.deepEqual(readReadyInputs({ READY_APP_STORE_URL: "http://x.com" }), { ok: false, missing: ["READY_APP_STORE_URL"] });

  // Ready with only the App Store link: no READY_SETUP_GUIDE_URL, no READY_FREE_DAYS_TERMS.
  assert.deepEqual(readReadyInputs(READY), { ok: true, inputs: { appStoreUrl: READY.READY_APP_STORE_URL } });
  // Setting the old two changes nothing, and they never reach the email.
  const withOld = readReadyInputs({ ...READY, READY_SETUP_GUIDE_URL: "https://x/guide", READY_FREE_DAYS_TERMS: "Then KES 299 a month." });
  assert.deepEqual(withOld, { ok: true, inputs: { appStoreUrl: READY.READY_APP_STORE_URL } });
  const r = renderEmail(readyEmail({ appStoreUrl: READY.READY_APP_STORE_URL }), "https://www.thamani.app", "1.x");
  for (const gone of ["guide", "14 days", "free", "x/guide"]) {
    assert.equal(r.text.includes(gone), false, `text has no "${gone}"`);
  }

  // The launch switch with only the App Store link is enough to send email 3.
  const config = readWaitlistConfig({ ...ENV, ...READY, WAITLIST_LAUNCHED: "on" });
  assert.ok(config.ready.ok);

  assert.equal(readWaitlistConfig(ENV).launched, false, "off unless set to on");
  assert.equal(readWaitlistConfig({ ...ENV, WAITLIST_LAUNCHED: "on" }).launched, true);
});

function mailbox() {
  const sent: OutgoingEmail[] = [];
  const mailer: Mailer = { send: async (e) => void sent.push(e) };
  return { sent, mailer };
}

test("switch off (today): a joiner gets email 1", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  await firstEmailSender(sendingWith(store, mailer, readWaitlistConfig({ ...ENV, ...READY })))!({ id: 5, email: "a@gmail.com", round: 0 });
  assert.equal(sent[0].subject, welcomeEmail.subject);
  assert.equal(sent[0].idempotencyKey, "waitlist-welcome-5");
  assert.deepEqual(store.marked, ["welcome_sent_at:5"]);
});

test("switch on: a new joiner gets email 3 right away, not email 1", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  const config = readWaitlistConfig({ ...ENV, ...READY, WAITLIST_LAUNCHED: "on" });
  await firstEmailSender(sendingWith(store, mailer, config))!({ id: 5, email: "a@gmail.com", round: 0 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "Thamani is here");
  assert.ok(sent[0].text.includes(`Download Thamani: ${READY.READY_APP_STORE_URL}`));
  assert.ok(sent[0].html.includes(`<a href="${READY.READY_APP_STORE_URL}"`));
  assert.equal(sent[0].idempotencyKey, "waitlist-ready-5");
  assert.deepEqual(store.marked, ["ready_sent_at:5"]);
});

test("switch on: someone rejoining after unsubscribing gets email 3 again, with a new key", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  const config = readWaitlistConfig({ ...ENV, ...READY, WAITLIST_LAUNCHED: "on" });
  await firstEmailSender(sendingWith(store, mailer, config))!({ id: 5, email: "a@gmail.com", round: 2 });
  assert.equal(sent[0].subject, "Thamani is here");
  assert.equal(sent[0].idempotencyKey, "waitlist-ready-5-2");
});

test("switch on without the App Store link: the join is saved, nothing is sent, no address logged", async () => {
  const env = { ...ENV, WAITLIST_FORM: "supabase", VERCEL_ENV: "production", WAITLIST_LAUNCHED: "on", READY_APP_STORE_URL: "REPLACE_ME" };
  const { impl, calls } = fakeFetch((call) => {
    if (call.url.endsWith("/rpc/consume_rate_limit")) return Response.json(true);
    if (call.url.endsWith("/rpc/waitlist_join")) return Response.json([{ outcome: "added", signup_id: 9, round: 0 }]);
    return Response.json({ id: "x" });
  });
  const backend = getBackend(env, impl);
  assert.equal(backend.firstEmail, undefined, "refuses to send email 3 without its links and terms");

  const logged: unknown[] = [];
  const original = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...args: unknown[]) => void logged.push(...args);
  const deferred: (() => Promise<void>)[] = [];
  try {
    const handler = createWaitlistHandler({ getBackend: () => backend, defer: (t) => void deferred.push(t) });
    const res = await handler(
      new Request("http://localhost/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.1" },
        body: JSON.stringify({ email: "a@gmail.com" }),
      }),
    );
    assert.equal(res.status, 201);
    await Promise.all(deferred.map((t) => t()));
  } finally {
    Object.assign(console, original);
  }
  assert.equal(deferred.length, 0);
  assert.ok(!calls.some((c) => c.url.includes("resend.com")), "no email sent");
  assert.ok(!JSON.stringify(logged).includes("gmail"), "no address logged");

  // The daily job names what's missing (names only) and sends nothing.
  const store = new FakeStore();
  store.welcome = [{ id: 1, email: "a@gmail.com" }];
  const { sent, mailer } = mailbox();
  const result = await runDailyJob(sendingWith(store, mailer, readWaitlistConfig(env)), { sleep: async () => {} });
  assert.deepEqual(result.readyMissing, ["READY_APP_STORE_URL"]);
  assert.equal(sent.length, 0);
});

test("switch on: the daily job sends no email 1 or 2 to anyone", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  store.welcome = [{ id: 1, email: "a@gmail.com" }];
  store.setup = [{ id: 2, email: "b@gmail.com" }];
  const config = readWaitlistConfig({ ...ENV, ...READY, WAITLIST_LAUNCHED: "on" });
  const result = await runDailyJob(sendingWith(store, mailer, config), { sleep: async () => {} });
  assert.equal(sent.length, 0);
  assert.deepEqual(store.marked, []);
  assert.equal(result.launched, true);
  assert.equal(result.readyMissing, undefined);
});
