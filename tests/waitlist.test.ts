import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidEmail, normalizeEmail, suggestEmail } from "../src/lib/waitlist/email.ts";
import { RateLimiter } from "../src/lib/waitlist/rate-limit.ts";
import { MemoryWaitlistStore, getWaitlistStore, WaitlistStoreUnavailableError } from "../src/lib/waitlist/store.ts";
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

test("switched off, the store saves nothing", () => {
  assert.throws(() => getWaitlistStore("off"), WaitlistStoreUnavailableError);
  assert.ok(getWaitlistStore("stand-in"));
});

function post(body: unknown, ip = "1.1.1.1") {
  return new Request("http://localhost/api/waitlist", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

test("handler saves once, then reports already on the list", async () => {
  const store = new MemoryWaitlistStore();
  const handler = createWaitlistHandler({ getStore: () => store, limiter: new RateLimiter(100, 60_000) });

  const first = await handler(post({ email: "Wanjiru@Gmail.com", company: "" }));
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { status: "joined" });

  const again = await handler(post({ email: " wanjiru@gmail.com ", company: "" }));
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { status: "already" });
});

test("handler rejects bad input and keeps nothing from bots", async () => {
  const store = new MemoryWaitlistStore();
  const handler = createWaitlistHandler({ getStore: () => store, limiter: new RateLimiter(100, 60_000) });

  const bad = await handler(post({ email: "wanjiru@gmail" }));
  assert.equal(bad.status, 400);

  const bot = await handler(post({ email: "bot@gmail.com", company: "Acme" }));
  assert.equal(bot.status, 201);
  assert.equal(await store.add("bot@gmail.com"), "added", "the honeypot email must not have been stored");
});

test("handler rate limits per caller", async () => {
  const handler = createWaitlistHandler({
    getStore: () => new MemoryWaitlistStore(),
    limiter: new RateLimiter(1, 60_000),
  });
  assert.equal((await handler(post({ email: "a@gmail.com" }, "9.9.9.9"))).status, 201);
  assert.equal((await handler(post({ email: "b@gmail.com" }, "9.9.9.9"))).status, 429);
});

test("handler reports failure without leaking the address", async () => {
  const handler = createWaitlistHandler({
    getStore: () => {
      throw new WaitlistStoreUnavailableError();
    },
    limiter: new RateLimiter(100, 60_000),
  });
  const res = await handler(post({ email: "wanjiru@gmail.com" }));
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.equal(text.includes("wanjiru"), false);
});
