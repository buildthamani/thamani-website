import { test } from "node:test";
import assert from "node:assert/strict";
import { readReadyInputs, readWaitlistConfig, type WaitlistConfig } from "../src/lib/waitlist/config.ts";
import { firstEmailSender, getBackend } from "../src/lib/waitlist/backend.ts";
import { createWaitlistHandler } from "../src/lib/waitlist/handler.ts";
import { SupabaseRateLimiter, SupabaseWaitlistStore, supabaseHeaders } from "../src/lib/waitlist/supabase.ts";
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
    "PS: You are a fog away from achieving your financial goals. The fog is not knowing where your money goes, and Thamani helps you clear it.",
  setup:
    "PS: You are still just a fog away from your financial goals. Setting up the Shortcut is how you will start to clear it on your iPhone.",
  ready: "PS: Remember the fog between you and your financial goals? Today you can start clearing it.",
};

test("emails use the draft's exact words, an unsubscribe link and one-click headers", () => {
  const r = renderEmail(welcomeEmail, "https://www.thamani.app", createUnsubscribeToken(5, SECRET));
  assert.equal(r.subject, "You are on the Thamani iPhone list");
  assert.ok(r.text.includes("Thank you for joining the waitlist. Thamani is coming soon to iPhone"));
  assert.ok(r.text.includes("Regards,\nAnne\nThamani"));
  assert.ok(r.text.includes(PS_LINES.welcome));
  assert.ok(r.html.includes("Here is what happens next."), "preview line");
  assert.match(r.text, /Unsubscribe: https:\/\/www\.thamani\.app\/unsubscribe\?t=5\./);
  assert.match(r.headers["List-Unsubscribe"], /^<https:\/\/www\.thamani\.app\/api\/unsubscribe\?t=5\..+>$/);
  assert.equal(r.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

  assert.equal(setupEmail.subject, "How Thamani will work on your iPhone");
  assert.ok(renderEmail(setupEmail, "https://www.thamani.app", "1.x").text.includes(PS_LINES.setup));

  const without = renderEmail(
    readyEmail({ appStoreUrl: "https://apps.apple.com/x", setupGuideUrl: "https://www.thamani.app/guide" }),
    "https://www.thamani.app",
    "1.x",
  );
  assert.ok(without.text.includes("First, install the app: https://apps.apple.com/x"));
  assert.equal(without.text.includes("14 days"), false, "free days only when they work");
  assert.ok(without.text.includes(PS_LINES.ready));
  const withDays = renderEmail(
    readyEmail({ appStoreUrl: "https://a", setupGuideUrl: "https://b", freeDaysTerms: "Then KES 299 a month." }),
    "https://www.thamani.app",
    "1.x",
  );
  assert.ok(withDays.text.includes("You can use Thamani free for up to 14 days. Then KES 299 a month."));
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

test("email 1 reads word for word as draft 19", () => {
  const r = renderEmail(welcomeEmail, "https://www.thamani.app", "1.x");
  assert.equal(welcomeEmail.subject, "You are on the Thamani iPhone list");
  assert.equal(welcomeEmail.preview, "Here is what happens next.");
  assert.equal(
    r.text,
    [
      "Hi,",
      "Thank you for joining the waitlist. Thamani is coming soon to iPhone, and I will email you the link when you can download it.",
      "You do not need to do anything for now. If you change your mind, you can unsubscribe at the bottom of any of these emails.",
      "Regards,\nAnne\nThamani",
      PS_LINES.welcome,
      "",
      "Unsubscribe: https://www.thamani.app/unsubscribe?t=1.x",
    ].join("\n\n"),
  );
  for (const removed of ["Before then", "one more email", "takes longer than we expect", "an update as well"]) {
    assert.equal(r.text.includes(removed), false, `text drops "${removed}"`);
    assert.equal(r.html.includes(removed), false, `html drops "${removed}"`);
  }
});

test("email 1 has its PS after the sign-off and before the unsubscribe link", () => {
  assertPsAfterSignOff(welcomeEmail, PS_LINES.welcome);
});

test("email 2 has its PS after the sign-off and before the unsubscribe link", () => {
  assertPsAfterSignOff(setupEmail, PS_LINES.setup);
});

test("email 3 has its PS after the sign-off and before the unsubscribe link, with or without free days", () => {
  assertPsAfterSignOff(readyEmail({ appStoreUrl: "https://a", setupGuideUrl: "https://b" }), PS_LINES.ready);
  assertPsAfterSignOff(
    readyEmail({ appStoreUrl: "https://a", setupGuideUrl: "https://b", freeDaysTerms: "Then KES 299 a month." }),
    PS_LINES.ready,
  );
});

test("email 2 opens with draft 20's first paragraph and has the set-up-once paragraph in place", () => {
  const r = renderEmail(setupEmail, "https://www.thamani.app", "1.x");
  const first =
    "Thamani works from your M-PESA messages. An iPhone does not give any app access to your SMS, so you will make the connection yourself using a Shortcut, which is a small automation in Apple's Shortcuts app.";
  assert.ok(r.text.startsWith(`Hi,\n\n${first}\n\n`), "text");
  assert.ok(r.html.includes(`<p style="margin:0 0 16px">Hi,</p>\n<p style="margin:0 0 16px">${first}</p>`), "html");
  for (const old of ["On Android", "once you allow it", "that access"]) {
    assert.equal(r.text.includes(old), false, `text drops "${old}"`);
    assert.equal(r.html.includes(old), false, `html drops "${old}"`);
  }

  // The set-up-once paragraph sits between "One thing to know..." and "You do not need to set up anything yet...".
  const before =
    "One thing to know before you start is that your record begins on the day you set it up. The first version cannot bring in your earlier messages, so if you join in the middle of a month, you will only see the part that comes after.";
  const once =
    "You only need to set up the Shortcut once. If you change phones or reinstall Thamani, you will need to set it up again.";
  const after = "You do not need to set up anything yet. I will send you the link and a guide when the app is ready.";
  assert.ok(r.text.includes(`${before}\n\n${once}\n\n${after}`), "text: set-up-once paragraph in place");
  const p = (s: string) => `<p style="margin:0 0 16px">${s}</p>`;
  assert.ok(r.html.includes(`${p(before)}\n${p(once)}\n${p(after)}`), "html: set-up-once paragraph in place");
  assert.equal(r.text.split(once).length, 2, "one set-up-once paragraph");

  assert.equal(setupEmail.subject, "How Thamani will work on your iPhone");
  assert.equal(setupEmail.preview, "What you will set up, and what it uses.");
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

// ---- Launch switch: WAITLIST_LAUNCHED ----

const READY = {
  READY_APP_STORE_URL: "https://apps.apple.com/app/thamani/id1",
  READY_SETUP_GUIDE_URL: "https://www.thamani.app/iphone-setup",
  READY_FREE_DAYS_TERMS: "none",
};

test("email 3 settings: all three required, names only when missing", () => {
  const empty = readReadyInputs({});
  assert.deepEqual(empty, { ok: false, missing: ["READY_APP_STORE_URL", "READY_SETUP_GUIDE_URL", "READY_FREE_DAYS_TERMS"] });

  const bad = readReadyInputs({ ...READY, READY_APP_STORE_URL: "REPLACE_ME", READY_SETUP_GUIDE_URL: "http://x.com" });
  assert.deepEqual(bad, { ok: false, missing: ["READY_APP_STORE_URL", "READY_SETUP_GUIDE_URL"] });

  const none = readReadyInputs(READY);
  assert.ok(none.ok && none.inputs.freeDaysTerms === undefined, '"none" leaves the free-days paragraph out');
  const terms = readReadyInputs({ ...READY, READY_FREE_DAYS_TERMS: "Then KES 299 a month." });
  assert.ok(terms.ok && terms.inputs.freeDaysTerms === "Then KES 299 a month.");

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
  assert.equal(sent[0].subject, "Thamani is ready for your iPhone");
  assert.ok(sent[0].text.includes(READY.READY_APP_STORE_URL));
  assert.equal(sent[0].idempotencyKey, "waitlist-ready-5");
  assert.deepEqual(store.marked, ["ready_sent_at:5"]);
});

test("switch on: someone rejoining after unsubscribing gets email 3 again, with a new key", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  const config = readWaitlistConfig({ ...ENV, ...READY, WAITLIST_LAUNCHED: "on" });
  await firstEmailSender(sendingWith(store, mailer, config))!({ id: 5, email: "a@gmail.com", round: 2 });
  assert.equal(sent[0].subject, "Thamani is ready for your iPhone");
  assert.equal(sent[0].idempotencyKey, "waitlist-ready-5-2");
});

test("switch on without the READY_* settings: the join is saved, nothing is sent, no address logged", async () => {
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
  assert.deepEqual(result.readyMissing, ["READY_APP_STORE_URL", "READY_SETUP_GUIDE_URL", "READY_FREE_DAYS_TERMS"]);
  assert.equal(sent.length, 0);
});

test("switch on: the daily job sends no email 1 or 2 to anyone", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  store.welcome = [{ id: 1, email: "a@gmail.com" }];
  store.setup = [{ id: 2, email: "b@gmail.com" }];
  const config = readWaitlistConfig({ ...ENV, ...READY, WAITLIST_LAUNCHED: "on", WAITLIST_SETUP_EMAIL: "on" });
  const result = await runDailyJob(sendingWith(store, mailer, config), { sleep: async () => {} });
  assert.equal(sent.length, 0);
  assert.deepEqual(store.marked, []);
  assert.equal(result.launched, true);
  assert.equal(result.readyMissing, undefined);
});
