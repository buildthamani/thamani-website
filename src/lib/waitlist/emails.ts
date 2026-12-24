// The three iPhone waitlist emails: the story version (24 December 2026),
// word for word from Copy whisperer's thamani-waitlist-story-version.md,
// signed Anne, approved by Eric with Riri's design. A copy of that words file
// is in tests/fixtures/ and the tests check every subject, preview line and
// paragraph against it. Do not edit the words here without a new draft.
//
// The HTML follows Riri's design (emails.py, thamani-waitlist-email-N.html)
// row for row: inline styles, tables, alt text and the dark-mode styles as
// designed. Its images are on this site, in public/email/waitlist/, and are
// linked by full URL from the configured site URL. The plain-text part is
// built from the same words.
//
// Each email gets a personal unsubscribe link at the bottom and the
// one-click List-Unsubscribe headers.

import { unsubscribeOneClickUrl, unsubscribePageUrl } from "./unsubscribe.ts";

/** Where the email images live, under public/. */
export const EMAIL_ASSET_PATH = "/email/waitlist";

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SIGNER = "Anne";

type Block =
  | { kind: "p"; text: string; emphasis?: boolean }
  /** Email 2's picture of the fog, with its dark-mode version. */
  | { kind: "fog" }
  /** Email 3's button. */
  | { kind: "button"; text: string; href: string };

interface Hero {
  image: string;
  /** Height at 600 px wide (the image is twice that). */
  height: number;
  headline?: string;
}

export interface EmailContent {
  subject: string;
  preview: string;
  hero: Hero;
  blocks: Block[];
  ps: string;
}

const p = (text: string, emphasis = false): Block => ({ kind: "p", text, emphasis });

// ---- Email 1: when they join ----

export const welcomeEmail: EmailContent = {
  subject: "Welcome to Thamani",
  preview: "Here is what happens next.",
  hero: { image: "thamani-waitlist-email-1-header.gif", height: 180, headline: "Welcome to Thamani" },
  blocks: [
    p("Hey there!"),
    p(
      "Thanks for joining the waitlist. Thamani is coming soon to iPhone, and I'll send you the link as soon as you can download it.",
    ),
    p(
      "For now, just relax. In a few days I'll tell you a short story about a supermarket queue, a loaf of bread and 640 bob.",
    ),
    p("If you change your mind, no hard feelings. You can unsubscribe at the bottom of any of these emails."),
  ],
  ps: "PS: You're just a fog away from your financial goals. The fog is when pesa imeisha and you can't tell where it went. Thamani helps you clear it.",
};

// ---- Email 2: a few days later ----

/** For people whose email 1 promised the story. */
export const STORY_LINE = "I promised you a story, so here it is.";
/** For early joiners, whose email 1 (the old one) never promised a story. */
export const STORY_LINE_EARLY_JOINERS = "I have a short story for you.";

export function storyEmail({ earlyJoiner }: { earlyJoiner: boolean }): EmailContent {
  return {
    subject: "So where did the money go?",
    preview: "The supermarket queue, the bread and the 640 bob.",
    hero: { image: "thamani-waitlist-email-2-header.png", height: 88 },
    blocks: [
      p("Hi again!"),
      p(`I'm so happy you joined us on this exciting journey. ${earlyJoiner ? STORY_LINE_EARLY_JOINERS : STORY_LINE}`),
      p(
        "Picture this. It's the 20th, and you're in the queue at the supermarket with bread, milk and a few small things. The total is 640 bob. You enter your PIN, your phone buzzes, and the message says you don't have enough money.",
      ),
      p(
        "You step aside and start scrolling through your messages. Your salary came in. Rent went out. You sent something home. Those ones you remember. But then there's 200 here and 500 there, and you can't say what half of them were for.",
      ),
      p("There was no big purchase. So pesa ilienda wapi?"),
      p("We call that the fog.", true),
      { kind: "fog" },
      p(
        "Now picture the 20th of another month. It's the same queue, with the same bread and milk. But this time you opened Thamani before you left the house, and you already know where your money went.",
      ),
      p(
        "That's the part I can't wait for you to see. The next time you hear from me, Thamani will be ready for your iPhone.",
      ),
    ],
    ps: "PS: The fog is why that plan of yours keeps moving to next year. We can't wait to help you clear it.",
  };
}

// ---- Email 3: launch day ----

export interface ReadyEmailInputs {
  appStoreUrl: string;
}

/**
 * Sent by hand at launch (scripts/send-ready-email.ts), and to joiners once
 * WAITLIST_LAUNCHED=on. It needs only the App Store link: there is no setup
 * guide link and no free-days paragraph any more, because the app takes
 * people through the setup (thamani-mobile issue 72 must be in the released
 * app before this goes out).
 */
export function readyEmail({ appStoreUrl }: ReadyEmailInputs): EmailContent {
  return {
    subject: "Thamani is here",
    preview: "You can now download it on your iPhone.",
    hero: { image: "thamani-waitlist-email-3-header.png", height: 200, headline: "Thamani is here" },
    blocks: [
      p("Hi,"),
      p("The wait is over. You can now download Thamani on your iPhone."),
      { kind: "button", text: "Download Thamani", href: appStoreUrl },
      p("The app will take you through the rest."),
      p("Then, the next time you ask yourself pesa ilienda wapi, open Thamani and see."),
      p("If you get stuck, just reply to this email and we'll sort you out."),
    ],
    ps: "PS: Remember the fog between you and your financial goals? Leo tunaanza kuiclear.",
  };
}

// ---- Rendering ----

const UNSUBSCRIBE_LABEL = "Unsubscribe";

/** Text content: &, < and > (quotes are left as they are, as in the design). */
const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Attribute values and the title. */
const escAttr = (s: string) => escText(s).replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
}

/** The plain-text part: the words file's paragraphs, then the unsubscribe link. */
function renderText(content: EmailContent, pageUrl: string): string {
  const body = content.blocks.flatMap((b) => {
    if (b.kind === "p") return [b.text];
    if (b.kind === "button") return [`${b.text}: ${b.href}`];
    return [];
  });
  return [...body, `Regards,\n${SIGNER}\nThamani`, content.ps, "", `${UNSUBSCRIBE_LABEL}: ${pageUrl}`].join("\n\n");
}

const HEAD = (subject: string, preview: string) => `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${escAttr(subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
a{color:#0050FF}
@media (prefers-color-scheme: dark){
 .bg{background:#0B1020 !important}
 .txt,.txt p{color:#E7EAF2 !important}
 .txt a{color:#7FB0FF !important}
 .muted,.muted a{color:#98A2B6 !important}
 .light-img{display:none !important;max-height:0 !important}
 .dark-img{display:block !important;max-height:none !important;width:100% !important;height:auto !important}
}
[data-ogsc] .bg{background:#0B1020 !important}
[data-ogsc] .txt,[data-ogsc] .txt p{color:#E7EAF2 !important}
[data-ogsc] .muted,[data-ogsc] .muted a{color:#98A2B6 !important}
</style>
<!--[if mso]><style>body,table,td,p,a,h1{font-family:Arial,sans-serif !important}</style><![endif]-->
</head>
<body class="bg" style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escAttr(preview)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background:#ffffff">
<tr><td align="center" style="padding:0">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
`;

const TEXT_CELL = (padding: string) =>
  `<tr><td class="txt" style="padding:${padding};font-family:${FONT};font-size:16px;line-height:1.55;color:#0f0f0f">\n`;

function renderHero(hero: Hero, asset: (name: string) => string): string {
  let out = `<tr><td bgcolor="#0050FF" align="center" style="background:#0050FF;padding:0;line-height:0;font-size:0;text-align:center">
<img src="${asset(hero.image)}" width="600" height="${hero.height}" alt="Thamani" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;color:#ffffff;font-family:${FONT};font-size:24px;font-weight:600;line-height:${hero.height}px;text-align:center;background:#0050FF"></td></tr>
`;
  if (hero.headline) {
    const blue = asset("thamani-email-hero-blue-1x1.png");
    out += `<tr><td bgcolor="#0050FF" background="${blue}" align="center" style="background:#0050FF url('${blue}');padding:2px 24px 34px;text-align:center">
<h1 style="margin:0;font-family:${FONT};font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-0.01em;color:#ffffff">${escText(hero.headline)}</h1></td></tr>
`;
  }
  return out;
}

function renderParagraph(b: { text: string; emphasis?: boolean }): string {
  const extra = b.emphasis ? ";font-size:20px;line-height:1.35;font-weight:600" : "";
  return `<p style="margin:0 0 16px${extra}">${escText(b.text)}</p>`;
}

const renderFog = (asset: (name: string) => string) => `<tr><td style="padding:4px 24px 20px">
<img class="light-img" src="${asset("thamani-email-2-fog-light.png")}" width="552" alt="A basket with bread and milk. On one side, receipts are scattered in fog. On the other, they are lined up clearly." style="display:block;width:100%;max-width:552px;height:auto;border:0;border-radius:14px;color:#0f0f0f;font-family:${FONT};font-size:14px;line-height:1.4">
<!--[if !mso]><!--><img class="dark-img" src="${asset("thamani-email-2-fog-dark.png")}" width="552" alt="" style="display:none;max-height:0;overflow:hidden;width:0;height:0;border:0;border-radius:14px"><!--<![endif]-->
</td></tr>
`;

function renderButton(text: string, href: string): string {
  const h = escAttr(href);
  const t = escText(text);
  return `<tr><td align="left" style="padding:4px 24px 24px">
<!--[if mso]><v:roundrect href="${h}" style="height:52px;v-text-anchor:middle;width:240px" arcsize="23%" stroke="f" fillcolor="#0050FF"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:17px;font-weight:bold">${t}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#0050FF" style="background:#0050FF;border-radius:12px">
<a href="${h}" style="display:inline-block;padding:15px 30px;font-family:${FONT};font-size:17px;line-height:1.3;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${t}</a>
</td></tr></table><!--<![endif]-->
</td></tr>
`;
}

function renderHtml(content: EmailContent, pageUrl: string, asset: (name: string) => string): string {
  let rows = renderHero(content.hero, asset);
  // Paragraphs between pictures and buttons share one text cell; the first
  // cell has the extra space under the header.
  let group: string[] = [];
  let first = true;
  const flush = () => {
    if (group.length === 0) return;
    rows += `${TEXT_CELL(first ? "28px 24px 0" : "0 24px")}${group.join("\n")}\n</td></tr>\n`;
    group = [];
    first = false;
  };
  for (const b of content.blocks) {
    if (b.kind === "p") {
      group.push(renderParagraph(b));
      continue;
    }
    flush();
    rows += b.kind === "fog" ? renderFog(asset) : renderButton(b.text, b.href);
  }
  flush();

  const foot = `${TEXT_CELL("4px 24px 0")}<p style="margin:0 0 16px">Regards,<br>${SIGNER}<br>Thamani</p>
<p style="margin:0 0 16px">${escText(content.ps)}</p>
</td></tr>
<tr><td class="muted" style="padding:16px 24px 40px;font-family:${FONT};font-size:13px;line-height:1.5;color:#727472"><a href="${escAttr(pageUrl)}" style="color:#727472">${UNSUBSCRIBE_LABEL}</a></td></tr>
</table>
</td></tr></table>
</body></html>
`;
  return HEAD(content.subject, content.preview) + rows + foot;
}

/** Full https URL of an email image on this site. */
export const emailAssetUrl = (siteUrl: string, name: string) =>
  `${siteUrl.replace(/\/+$/, "")}${EMAIL_ASSET_PATH}/${name}`;

export function renderEmail(content: EmailContent, siteUrl: string, unsubscribeToken: string): RenderedEmail {
  const pageUrl = unsubscribePageUrl(siteUrl, unsubscribeToken);
  const oneClickUrl = unsubscribeOneClickUrl(siteUrl, unsubscribeToken);
  return {
    subject: content.subject,
    text: renderText(content, pageUrl),
    html: renderHtml(content, pageUrl, (name) => emailAssetUrl(siteUrl, name)),
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
