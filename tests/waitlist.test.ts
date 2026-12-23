import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidEmail, normalizeEmail, suggestEmail } from "../src/lib/waitlist/email.ts";
import { RateLimiter } from "../src/lib/waitlist/rate-limit.ts";
import { MemoryWaitlistStore, WaitlistStoreUnavailableError } from "../src/lib/waitlist/store.ts";
import { getBackend, type Backend } from "../src/lib/waitlist/backend.ts";
import { createWaitlistHandler } from "../src/lib/waitlist/handler.ts";
import { getWaitlistMode } from "../src/lib/waitlist/mode.ts";

test("valid and mistyped emails", () => {
  assert.equal(isValidEmail("wanjiru@gmail.com"), true);
  assert.equal(isValidEmail("  Wanjiru@Gmail.com "), true);
  assert.equal(isValidEmail(""), false);
  assert.equal(isValidEmail("wanjiru@gmail"), false);
  assert.equal(isValidEmail("wanjiru gmail.com"), false);
  assert.equal(isValidEmail("wanjiru@gmail.c"), false);
  assert.equal(isValidEmail(`${"a".repeat(250)}@x.com`), false);
});

test("normalizes so one address is one entry", () => {
  assert.equal(normalizeEmail("  Wanjiru@Gmail.COM "), "wanjiru@gmail.com");
});

test("suggests a fix for common domain typos only", () => {
  assert.equal(suggestEmail("wanjiru@gmial.com"), "wanjiru@gmail.com");
  assert.equal(suggestEmail("wanjiru@gmail.con"), "wanjiru@gmail.com");
  assert.equal(suggestEmail("wanjiru@yaho.com"), "wanjiru@yahoo.com");
  assert.equal(suggestEmail("wanjiru@gmail.com"), null);
  assert.equal(suggestEmail("wanjiru@safaricom.co.ke"), null);
  assert.equal(suggestEmail("wanjiru@gmail"), null);
});

test("rate limiter allows max uses per window", () => {
  const limiter = new RateLimiter(2, 1000);
  assert.equal(limiter.consume("a", 0), true);
  assert.equal(limiter.consume("a", 10), true);
  assert.equal(limiter.consume("a", 20), false);
  assert.equal(limiter.consume("b", 20), true);
  assert.equal(limiter.consume("a", 1011), true);
});

test("the WAITLIST_FORM switch defaults to off on the live site only", () => {
  assert.equal(getWaitlistMode({ VERCEL_ENV: "production" }), "off");
  assert.equal(getWaitlistMode({ VERCEL_ENV: "preview" }), "stand-in");
  assert.equal(getWaitlistMode({}), "stand-in");
  assert.equal(getWaitlistMode({ VERCEL_ENV: "production", WAITLIST_FORM: "stand-in" }), "stand-in");
  assert.equal(getWaitlistMode({ VERCEL_ENV: "preview", WAITLIST_FORM: " OFF " }), "off");
  assert.equal(getWaitlistMode({ VERCEL_ENV: "production", WAITLIST_FORM: "yes" }), "off");
});

test("supabase mode is used only off previews", () => {
  assert.equal(getWaitlistMode({ VERCEL_ENV: "production", WAITLIST_FORM: "supabase" }), "supabase");
  assert.equal(getWaitlistMode({ VERCEL_ENV: "preview", WAITLIST_FORM: "supabase" }), "stand-in");
});

test("switched off, nothing is saved; supabase mode without settings refuses", () => {
  assert.throws(() => getBackend({ VERCEL_ENV: "production" }), WaitlistStoreUnavailableError);
  assert.throws(() => getBackend({ VERCEL_ENV: "production", WAITLIST_FORM: "supabase" }), /settings missing/);
  const standIn = getBackend({ VERCEL_ENV: "preview" });
  assert.equal(standIn.firstEmail, undefined, "the stand-in sends no email");
});

function post(body: unknown, ip = "1.1.1.1") {
  return new Request("http://localhost/api/waitlist", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function backend(store = new MemoryWaitlistStore(), limiter = new RateLimiter(100, 60_000)): Backend {
  return { store, limiter };
}

test("handler saves once, then reports already on the list", async () => {
  const b = backend();
  const handler = createWaitlistHandler({ getBackend: () => b });

  const first = await handler(post({ email: "Wanjiru@Gmail.com", company: "" }));
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { status: "joined" });

  const again = await handler(post({ email: " wanjiru@gmail.com ", company: "" }));
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { status: "already" });
});

test("handler sends the welcome only for a new signup, after responding", async () => {
  const welcomed: { id: number; email: string }[] = [];
  const deferred: (() => Promise<void>)[] = [];
  const b: Backend = { ...backend(), firstEmail: async (s) => void welcomed.push(s) };
  const handler = createWaitlistHandler({ getBackend: () => b, defer: (task) => void deferred.push(task) });

  assert.equal((await handler(post({ email: "Wanjiru@Gmail.com" }))).status, 201);
  assert.equal((await handler(post({ email: "wanjiru@gmail.com" }))).status, 200);
  assert.equal(welcomed.length, 0, "nothing is sent before the response");
  await Promise.all(deferred.map((t) => t()));
  assert.deepEqual(welcomed, [{ id: 1, email: "wanjiru@gmail.com", round: 0 }]);
});

test("rejoining after unsubscribing resubscribes, sends the welcome again and looks like a new join", async () => {
  const welcomed: { id: number; email: string; round?: number }[] = [];
  const deferred: (() => Promise<void>)[] = [];
  const store = new MemoryWaitlistStore();
  const b: Backend = { ...backend(store), firstEmail: async (s) => void welcomed.push(s) };
  const handler = createWaitlistHandler({ getBackend: () => b, defer: (task) => void deferred.push(task) });

  const first = await handler(post({ email: "wanjiru@gmail.com" }));
  assert.equal(first.status, 201);
  await store.unsubscribe(1);

  const back = await handler(post({ email: "Wanjiru@gmail.com" }));
  assert.equal(back.status, 201, "same response as a new signup");
  assert.deepEqual(await back.json(), { status: "joined" });
  await Promise.all(deferred.map((t) => t()));
  assert.deepEqual(welcomed, [
    { id: 1, email: "wanjiru@gmail.com", round: 0 },
    { id: 1, email: "wanjiru@gmail.com", round: 1 },
  ]);
  deferred.length = 0;

  // Subscribed again, so a third try is "already on the list" and sends nothing.
  const third = await handler(post({ email: "wanjiru@gmail.com" }));
  assert.equal(third.status, 200);
  assert.deepEqual(await third.json(), { status: "already" });
  assert.equal(deferred.length, 0, "no welcome queued");
});

test("rejoining still counts against the join rate limit", async () => {
  const store = new MemoryWaitlistStore();
  const b = backend(store, new RateLimiter(1, 60_000));
  const handler = createWaitlistHandler({ getBackend: () => b });
  assert.equal((await handler(post({ email: "wanjiru@gmail.com" }))).status, 201);
  await store.unsubscribe(1);
  assert.equal((await handler(post({ email: "wanjiru@gmail.com" }))).status, 429);
});

test("a failed welcome send does not fail the join", async () => {
  const deferred: (() => Promise<void>)[] = [];
  const b: Backend = {
    ...backend(),
    firstEmail: async () => {
      throw new Error("Resend send failed (500)");
    },
  };
  const handler = createWaitlistHandler({ getBackend: () => b, defer: (task) => void deferred.push(task) });
  assert.equal((await handler(post({ email: "a@gmail.com" }))).status, 201);
  await Promise.all(deferred.map((t) => t()));
});

test("handler rejects bad input and keeps nothing from bots", async () => {
  const store = new MemoryWaitlistStore();
  const handler = createWaitlistHandler({ getBackend: () => backend(store) });

  const bad = await handler(post({ email: "wanjiru@gmail" }));
  assert.equal(bad.status, 400);

  const bot = await handler(post({ email: "bot@gmail.com", company: "Acme" }));
  assert.equal(bot.status, 201);
  assert.equal((await store.add("bot@gmail.com")).result, "added", "the honeypot email must not have been stored");
});

test("handler rate limits per caller", async () => {
  const b = backend(new MemoryWaitlistStore(), new RateLimiter(1, 60_000));
  const handler = createWaitlistHandler({ getBackend: () => b });
  assert.equal((await handler(post({ email: "a@gmail.com" }, "9.9.9.9"))).status, 201);
  assert.equal((await handler(post({ email: "b@gmail.com" }, "9.9.9.9"))).status, 429);
});

test("handler reports failure without leaking the address", async () => {
  const handler = createWaitlistHandler({
    getBackend: () => {
      throw new WaitlistStoreUnavailableError();
    },
  });
  const res = await handler(post({ email: "wanjiru@gmail.com" }));
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.equal(text.includes("wanjiru"), false);
});
