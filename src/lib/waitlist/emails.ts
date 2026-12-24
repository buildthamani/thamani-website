// The three waitlist emails, word for word from Copy whisperer's draft 15
// (Part 2), approved by Eric on 23 December, with the approved PS lines
// added after the sign-off. Do not edit the words here without a new draft.
//
// Each email gets a personal unsubscribe link at the bottom and the
// one-click List-Unsubscribe headers.

import { unsubscribeOneClickUrl, unsubscribePageUrl } from "./unsubscribe.ts";

export interface EmailContent {
  subject: string;
  preview: string;
  /** Paragraphs; a paragraph is a list of pieces, plain text or links. */
  paragraphs: Piece[][];
}

type Piece = string | { href: string; text: string };

const SIGN_OFF: Piece[][] = [["Regards,\nAnne\nThamani"]];

/** The sign-off, then the email's own PS as a paragraph of its own. */
const signOffWithPs = (ps: string): Piece[][] => [...SIGN_OFF, [ps]];

export const welcomeEmail: EmailContent = {
  subject: "You are on the Thamani iPhone list",
  preview: "Here is what happens next.",
  paragraphs: [
    ["Hi,"],
    [
      "Thank you for joining the waitlist. Thamani is coming soon to iPhone, and I will email you the link when you can download it.",
    ],
    [
      "Before then, I will send you one more email about how the setup works. It is a bit different from Android, since an iPhone does not give apps access to your SMS, and I would like you to know what to expect.",
    ],
    ["If the app takes longer than we expect, I will send you an update as well."],
    [
      "You do not need to do anything for now. If you change your mind, you can unsubscribe at the bottom of any of these emails.",
    ],
    ...signOffWithPs(
      "PS: You are a fog away from achieving your financial goals. The fog is not knowing where your money goes, and Thamani helps you clear it.",
    ),
  ],
};

// Switched off (WAITLIST_SETUP_EMAIL) until Eric confirms: the Shortcut passes
// on only M-PESA messages, the record stays on the iPhone, and whether the
// setup has to be repeated after an update or a reinstall.
export const setupEmail: EmailContent = {
  subject: "How Thamani will work on your iPhone",
  preview: "What you will set up, and what it uses.",
  paragraphs: [
    ["Hi,"],
    [
      "On Android, Thamani works from your M-PESA messages once you allow it. An iPhone does not give any app that access, so you will make the connection yourself using a Shortcut, which is a small automation in Apple's Shortcuts app.",
    ],
    [
      "When a new M-PESA message comes in, the Shortcut passes it to Thamani. Thamani then adds it to your record, so that you get to see where your money went without typing it in.",
    ],
    [
      "The Shortcut is only for your M-PESA messages, so your personal ones are not passed on. Your record stays on your phone. We never lend, and we never sell your data.",
    ],
    [
      "One thing to know before you start is that your record begins on the day you set it up. The first version cannot bring in your earlier messages, so if you join in the middle of a month, you will only see the part that comes after.",
    ],
    ["You do not need to set up anything yet. I will send you the link and a guide when the app is ready."],
    ...signOffWithPs(
      "PS: You are still just a fog away from your financial goals. Setting up the Shortcut is how you will start to clear it on your iPhone.",
    ),
  ],
};

export interface ReadyEmailInputs {
  appStoreUrl: string;
  setupGuideUrl: string;
  /**
   * Only if the free days work in the released iPhone app: the exact iPhone
   * terms and App Store price, which follow "You can use Thamani free for up
   * to 14 days." Leave out otherwise.
   */
  freeDaysTerms?: string;
}

/** Sent by hand at launch (scripts/send-ready-email.ts). */
export function readyEmail({ appStoreUrl, setupGuideUrl, freeDaysTerms }: ReadyEmailInputs): EmailContent {
  return {
    subject: "Thamani is ready for your iPhone",
    preview: "Your download link and the setup guide.",
    paragraphs: [
      ["Hi,"],
      ["I am happy to share that you can now download Thamani on your iPhone."],
      ["First, install the app: ", { href: appStoreUrl, text: appStoreUrl }],
      ["Then set up the Shortcut with this guide: ", { href: setupGuideUrl, text: setupGuideUrl }],
      [
        "Your record starts from the day you finish the setup, so it helps to do it before your next few payments. After that, use M-PESA the way you normally do and open Thamani after a few days to see where your money went.",
      ],
      ...(freeDaysTerms ? [[`You can use Thamani free for up to 14 days. ${freeDaysTerms.trim()}`]] : []),
      [
        "If you get stuck, reply to this email and tell me which step you are on, and we will help you from there.",
      ],
      ...signOffWithPs("PS: Remember the fog between you and your financial goals? Today you can start clearing it."),
    ],
  };
}

// The link label is not in the draft; "Unsubscribe" matches email 1's
// "you can unsubscribe at the bottom of any of these emails".
const UNSUBSCRIBE_LABEL = "Unsubscribe";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
}

export function renderEmail(content: EmailContent, siteUrl: string, unsubscribeToken: string): RenderedEmail {
  const pageUrl = unsubscribePageUrl(siteUrl, unsubscribeToken);
  const oneClickUrl = unsubscribeOneClickUrl(siteUrl, unsubscribeToken);

  const text = [
    ...content.paragraphs.map((p) => p.map((piece) => (typeof piece === "string" ? piece : piece.href)).join("")),
    "",
    `${UNSUBSCRIBE_LABEL}: ${pageUrl}`,
  ].join("\n\n");

  const body = content.paragraphs
    .map((p) => {
      const inner = p
        .map((piece) =>
          typeof piece === "string"
            ? escape(piece).replace(/\n/g, "<br>")
            : `<a href="${escape(piece.href)}" style="color:#0050FF">${escape(piece.text)}</a>`,
        )
        .join("");
      return `<p style="margin:0 0 16px">${inner}</p>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(content.subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(content.preview)}</div>
<div style="max-width:560px;margin:0 auto;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#0f0f0f">
${body}
<p style="margin:32px 0 0;font-size:13px;color:#727472"><a href="${escape(pageUrl)}" style="color:#727472">${UNSUBSCRIBE_LABEL}</a></p>
</div>
</body></html>`;

  return {
    subject: content.subject,
    text,
    html,
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
