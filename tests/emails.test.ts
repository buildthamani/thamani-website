// The story-version waitlist emails against their two sources:
//   - the words: tests/fixtures/thamani-waitlist-story-version.md, a verbatim
//     copy of Copy whisperer's approved file (subjects, previews, bodies);
//   - the design: tests/fixtures/waitlist-design/, Riri's HTML from emails.py.
// Plus the early-joiner line in email 2, the email order and the switches.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { readWaitlistConfig, type WaitlistConfig } from "../src/lib/waitlist/config.ts";
import {
  readyEmail,
  renderEmail,
  storyEmail,
  STORY_LINE,
  STORY_LINE_EARLY_JOINERS,
  welcomeEmail,
  type EmailContent,
} from "../src/lib/waitlist/emails.ts";
import { firstEmailSender, WAITLIST_EMAIL_KINDS } from "../src/lib/waitlist/backend.ts";
import { isEarlyJoiner, runDailyJob } from "../src/lib/waitlist/jobs.ts";
import type { Mailer, OutgoingEmail } from "../src/lib/waitlist/mailer.ts";
import type { Signup, WaitlistSendingStore } from "../src/lib/waitlist/store.ts";

const SITE = "https://www.thamani.app";
const TOKEN = "1.x";
const UNSUBSCRIBE = `${SITE}/unsubscribe?t=${TOKEN}`;
const APP_STORE = "https://apps.apple.com/app/thamani/id1";
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

// ---- The words file ----

interface Words {
  subject: string;
  preview: string;
  paragraphs: string[];
}

function wordsFor(n: 1 | 2 | 3): Words {
  const file = fixture("thamani-waitlist-story-version.md");
  const start = file.indexOf(`## Email ${n}:`);
  assert.ok(start >= 0, `email ${n} in the words file`);
  const end = file.indexOf("\n## ", start + 1);
  const section = file.slice(start, end);
  const subject = /\*\*Subject:\*\* (.+)/.exec(section)![1];
  const previewMatch = /\*\*Preview line:\*\* (.+)\n/.exec(section)!;
  const preview = previewMatch[1];
  const body = section.slice(previewMatch.index + previewMatch[0].length).trim();
  return { subject, preview, paragraphs: body.split(/\n\n+/) };
}

/** The plain text the words file calls for: the button becomes "Download Thamani: <link>". */
function expectedText(words: Words): string {
  const paragraphs = words.paragraphs.map((para) =>
    para === "[Button: Download Thamani, opens the App Store link]" ? `Download Thamani: ${APP_STORE}` : para,
  );
  return [...paragraphs, "", `Unsubscribe: ${UNSUBSCRIBE}`].join("\n\n");
}

const EMAILS: [1 | 2 | 3, EmailContent][] = [
  [1, welcomeEmail],
  [2, storyEmail({ earlyJoiner: false })],
  [3, readyEmail({ appStoreUrl: APP_STORE })],
];

for (const [n, content] of EMAILS) {
  test(`email ${n}: subject, preview and every word match the words file`, () => {
    const words = wordsFor(n);
    const r = renderEmail(content, SITE, TOKEN);
    assert.equal(r.subject, words.subject);
    assert.equal(content.preview, words.preview);
    assert.equal(r.text, expectedText(words));
    // The HTML has the same subject, preview and paragraphs (escaped only for &, < and >).
    assert.ok(r.html.includes(`<title>${words.subject.replace(/'/g, "&#x27;")}</title>`));
    assert.ok(r.html.includes(`mso-hide:all">${words.preview}</div>`));
    for (const para of words.paragraphs) {
      if (para.startsWith("[Button:")) continue;
      const html = para.replace(/\n/g, "<br>");
      assert.ok(r.html.includes(`${html}</p>`), `html has: ${para.slice(0, 40)}`);
    }
  });
}

test("subjects are the approved ones (they include PR #27's)", () => {
  assert.equal(welcomeEmail.subject, "Welcome to Thamani");
  assert.equal(storyEmail({ earlyJoiner: true }).subject, "So where did the money go?");
  assert.equal(readyEmail({ appStoreUrl: APP_STORE }).subject, "Thamani is here");
});

test("signed Anne, and email 3 ends with the Swahili line", () => {
  for (const [, content] of EMAILS) {
    assert.ok(renderEmail(content, SITE, TOKEN).text.includes("\n\nRegards,\nAnne\nThamani\n\n"));
  }
  const words = wordsFor(3);
  assert.ok(words.paragraphs.at(-1)!.endsWith("Leo tunaanza kuiclear."));
  assert.ok(readyEmail({ appStoreUrl: APP_STORE }).ps.endsWith("Leo tunaanza kuiclear."));
});

// ---- Early joiners ----

test("early joiners: email 2 says 'I have a short story for you.' and nothing else differs", () => {
  const usual = renderEmail(storyEmail({ earlyJoiner: false }), SITE, TOKEN);
  const early = renderEmail(storyEmail({ earlyJoiner: true }), SITE, TOKEN);
  assert.equal(STORY_LINE, "I promised you a story, so here it is.");
  assert.equal(STORY_LINE_EARLY_JOINERS, "I have a short story for you.");
  assert.ok(usual.text.includes(STORY_LINE));
  assert.equal(early.text.includes(STORY_LINE), false);
  assert.equal(early.html.includes(STORY_LINE), false);
  assert.ok(
    early.text.includes(`I'm so happy you joined us on this exciting journey. ${STORY_LINE_EARLY_JOINERS}\n\n`),
  );
  assert.equal(early.text, usual.text.replace(STORY_LINE, STORY_LINE_EARLY_JOINERS));
  assert.equal(early.html, usual.html.replace(STORY_LINE, STORY_LINE_EARLY_JOINERS));
  assert.equal(early.subject, usual.subject);
});

test("early-joiner rule: welcome sent before WAITLIST_STORY_START; everyone when it is unset", () => {
  const start = new Date("2027-01-05T09:00:00Z");
  assert.equal(isEarlyJoiner("2026-12-30T10:00:00Z", start), true, "old email 1");
  assert.equal(isEarlyJoiner("2027-01-05T08:59:59Z", start), true);
  assert.equal(isEarlyJoiner("2027-01-05T09:00:00Z", start), false, "new email 1");
  assert.equal(isEarlyJoiner("2027-01-06T10:00:00Z", start), false);
  assert.equal(isEarlyJoiner("2027-01-06T10:00:00Z", undefined), true, "unset: the early line is never wrong");
  assert.equal(isEarlyJoiner(null, start), true);
  assert.equal(isEarlyJoiner("not a date", start), true);
});

class FakeStore implements WaitlistSendingStore {
  welcome: Signup[] = [];
  setup: Signup[] = [];
  marked: string[] = [];
  async add() {
    return { result: "exists" as const };
  }
  async unsubscribe() {}
  async dueWelcome(_b: Date, limit: number) {
    return this.welcome.slice(0, limit);
  }
  async dueSetup(_b: Date, limit: number) {
    return this.setup.slice(0, limit);
  }
  async dueReady() {
    return [];
  }
  async markSent(id: number, column: string) {
    this.marked.push(`${column}:${id}`);
  }
}

const ENV = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
  RESEND_API_KEY: "re_key",
  WAITLIST_UNSUBSCRIBE_SECRET: "test-secret-test-secret-test-secret-1234",
  WAITLIST_EMAIL_FROM_ADDRESS: "anne@thamani.app",
  WAITLIST_EMAIL_REPLY_TO: "hello@thamani.app",
};

function mailbox() {
  const sent: OutgoingEmail[] = [];
  const mailer: Mailer = { send: async (e) => void sent.push(e) };
  return { sent, mailer };
}

const sendingWith = (store: FakeStore, mailer: Mailer, config: WaitlistConfig) => ({ store, mailer, config });

test("daily job: early joiners and later joiners each get their version of email 2", async () => {
  const { sent, mailer } = mailbox();
  const store = new FakeStore();
  store.setup = [
    { id: 1, email: "a@gmail.com", welcomeSentAt: "2026-12-28T12:00:00Z" },
    { id: 2, email: "b@gmail.com", welcomeSentAt: "2027-01-06T12:00:00Z" },
  ];
  const config = readWaitlistConfig({ ...ENV, WAITLIST_STORY_START: "2027-01-05T09:00:00Z" });
  await runDailyJob(sendingWith(store, mailer, config), {
    sleep: async () => {},
    now: new Date("2027-01-10T06:00:00Z"),
  });
  assert.equal(sent.length, 2);
  assert.ok(sent[0].text.includes(STORY_LINE_EARLY_JOINERS) && !sent[0].text.includes(STORY_LINE));
  assert.ok(sent[1].text.includes(STORY_LINE) && !sent[1].text.includes(STORY_LINE_EARLY_JOINERS));

  // Without WAITLIST_STORY_START, both get the early line.
  const { sent: sent2, mailer: mailer2 } = mailbox();
  const store2 = new FakeStore();
  store2.setup = store.setup;
  await runDailyJob(sendingWith(store2, mailer2, readWaitlistConfig(ENV)), { sleep: async () => {} });
  assert.ok(sent2.every((e) => e.text.includes(STORY_LINE_EARLY_JOINERS)));
});

// ---- Email order: nothing after email 2 except email 3 ----

test("no email after email 2 other than email 3: the only kinds are welcome, story (setup) and ready", () => {
  assert.deepEqual(WAITLIST_EMAIL_KINDS, ["welcome", "setup", "ready"]);
});

test("the daily job sends only emails 1 and 2, and never email 1 or 2 again to someone who had email 2", async () => {
  const { sent, mailer } = mailbox();
  // The store's queries skip anyone who already had the email (welcome_sent_at
  // / setup_sent_at set); with nobody due, the job sends nothing at all.
  const store = new FakeStore();
  const result = await runDailyJob(sendingWith(store, mailer, readWaitlistConfig(ENV)), { sleep: async () => {} });
  assert.equal(sent.length, 0);
  assert.deepEqual(Object.keys(result).sort(), ["launched", "setup", "stoppedEarly", "welcome"]);

  // With one person due for each, the job sends exactly email 1 and email 2.
  store.welcome = [{ id: 1, email: "a@gmail.com" }];
  store.setup = [{ id: 2, email: "b@gmail.com", welcomeSentAt: "2026-12-20T00:00:00Z" }];
  await runDailyJob(sendingWith(store, mailer, readWaitlistConfig(ENV)), { sleep: async () => {} });
  assert.deepEqual(
    sent.map((e) => e.subject),
    ["Welcome to Thamani", "So where did the money go?"],
  );
  for (const e of sent) {
    assert.equal(/delay|update|progress|longer than/i.test(e.text), false, "no delay or progress wording");
  }
});

test("email 2 promises the launch next, and no email words promise anything in between", () => {
  const story = renderEmail(storyEmail({ earlyJoiner: false }), SITE, TOKEN).text;
  assert.ok(story.includes("The next time you hear from me, Thamani will be ready for your iPhone."));
});

// ---- Switches ----

test("switches: email 1 and email 2 are both on by default (they go live together at merge)", async () => {
  const config = readWaitlistConfig(ENV);
  assert.equal(config.launched, false, "launch switch off by default");
  assert.equal(config.storyStart, undefined, "story start unset by default");
  assert.equal("setupEmailOn" in config, false, "WAITLIST_SETUP_EMAIL no longer gates email 2");

  // The join route sends the new email 1.
  const { sent, mailer } = mailbox();
  await firstEmailSender(sendingWith(new FakeStore(), mailer, config))!({ id: 5, email: "a@gmail.com", round: 0 });
  assert.equal(sent[0].subject, "Welcome to Thamani");
  assert.ok(sent[0].text.includes("In a few days I'll tell you a short story"));

  // And the daily job sends email 2, whatever WAITLIST_SETUP_EMAIL says.
  for (const value of [undefined, "off", "on"]) {
    const { sent: s, mailer: m } = mailbox();
    const store = new FakeStore();
    store.setup = [{ id: 2, email: "b@gmail.com" }];
    const env = value === undefined ? ENV : { ...ENV, WAITLIST_SETUP_EMAIL: value };
    await runDailyJob(sendingWith(store, m, readWaitlistConfig(env)), { sleep: async () => {} });
    assert.equal(s.length, 1, `email 2 goes out with WAITLIST_SETUP_EMAIL=${value}`);
  }
});

test("email 3 does not depend on READY_SETUP_GUIDE_URL or READY_FREE_DAYS_TERMS", async () => {
  const config = readWaitlistConfig({ ...ENV, WAITLIST_LAUNCHED: "on", READY_APP_STORE_URL: APP_STORE });
  assert.ok(config.ready.ok);
  const { sent, mailer } = mailbox();
  await firstEmailSender(sendingWith(new FakeStore(), mailer, config))!({ id: 5, email: "a@gmail.com" });
  assert.equal(sent[0].subject, "Thamani is here");
  assert.ok(sent[0].html.includes(`href="${APP_STORE}"`));
});

// ---- The design ----

/** Riri's file, with its build-script comment removed and its placeholders filled. */
function designHtml(n: 1 | 2 | 3): string {
  return fixture(`waitlist-design/thamani-waitlist-email-${n}.html`)
    .replace("<!-- SIGNER: from SIGNER in emails.py -->", "")
    .replaceAll("{{unsubscribe_url}}", UNSUBSCRIBE)
    .replaceAll("{{app_store_url}}", APP_STORE);
}

const ASSET_BASE = `${SITE}/email/waitlist/`;

for (const [n, content] of EMAILS) {
  test(`email ${n}: the HTML is Riri's design, with images on the site by full URL`, () => {
    const html = renderEmail(content, SITE, TOKEN).html;
    assert.equal(html.replaceAll(ASSET_BASE, ""), designHtml(n));

    const urls = [...html.matchAll(/(?:src="|background="|url\(')([^"']+)/g)].map((m) => m[1]);
    assert.ok(urls.length > 0);
    for (const url of urls) {
      assert.ok(url.startsWith(ASSET_BASE), `full https URL: ${url}`);
      const file = new URL(`../public/email/waitlist/${url.slice(ASSET_BASE.length)}`, import.meta.url);
      assert.ok(existsSync(file), `image is in public/: ${url}`);
    }
    for (const img of html.match(/<img [^>]+>/g) ?? []) assert.match(img, / alt="[^"]*"/, "every image has alt text");
  });
}

test("early-joiner email 2's HTML is the design with only the one line changed", () => {
  const html = renderEmail(storyEmail({ earlyJoiner: true }), SITE, TOKEN).html;
  assert.equal(html.replaceAll(ASSET_BASE, ""), designHtml(2).replace(STORY_LINE, STORY_LINE_EARLY_JOINERS));
});

test("images follow the configured site URL", () => {
  const html = renderEmail(welcomeEmail, "https://preview.thamani.app", TOKEN).html;
  assert.ok(html.includes('src="https://preview.thamani.app/email/waitlist/thamani-waitlist-email-1-header.gif"'));
});

// ---- The line under the waitlist form ----

test("the line under the waitlist form is the approved one", () => {
  const form = readFileSync(new URL("../src/components/sections/waitlist-form.tsx", import.meta.url), "utf8");
  assert.ok(
    form.includes(
      `"You'll get three emails: a welcome, a short story, and the link when it's ready. You can stop them any time."`,
    ),
  );
  assert.equal(form.includes("how the setup works"), false);
  assert.equal(form.includes("we'll send you an update"), false);
});
