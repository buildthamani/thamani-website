import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { readWaitlistConfig } from "@/lib/waitlist/config";
import { verifyUnsubscribeToken } from "@/lib/waitlist/unsubscribe";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Unsubscribe · Thamani",
  robots: { index: false, follow: false },
};

// Words from Copy whisperer (24 Dec), pending Eric's OK.
const WORDS = {
  ask: {
    title: "Unsubscribe from the iPhone waitlist?",
    body: "We'll take you off the list and stop emailing you. This means you won't get the link when Thamani is ready for iPhone.",
    button: "Unsubscribe",
  },
  done: {
    title: "You're unsubscribed",
    body: "You won't get any more emails from the iPhone waitlist. When Thamani is ready for iPhone, you can still find it on thamani.app.",
  },
  invalid: {
    title: "This link isn't working",
    body: "Part of the link may be missing. Open the email again and tap Unsubscribe at the bottom. If it still doesn't work, reply to that email and we'll take you off the list.",
  },
  error: {
    title: "We couldn't unsubscribe you just now",
    body: "Wait a few minutes, then open the email and tap Unsubscribe again. If it still doesn't work, reply to that email and we'll take you off the list.",
  },
};

function validToken(token: string | undefined): boolean {
  try {
    return verifyUnsubscribeToken(token, readWaitlistConfig().secret) !== null;
  } catch {
    return false;
  }
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.t === "string" ? params.t : undefined;

  let state: "ask" | "done" | "invalid" | "error";
  if (params.done) state = "done";
  else if (params.error) state = "error";
  else if (params.invalid || !validToken(token)) state = "invalid";
  else state = "ask";
  const words = WORDS[state];

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex items-center gap-2.5">
          <Image src="/thamani-blue.svg" alt="Thamani" width={32} height={32} />
          <span className="text-lg font-semibold tracking-tight text-black">Thamani</span>
        </Link>
        <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-[#0f0f0f]">{words.title}</h1>
        <p className="mt-3 text-base leading-normal text-[#3c3e3c]">{words.body}</p>
        {state === "ask" && token && (
          <form method="post" action="/api/unsubscribe" className="mt-6">
            <input type="hidden" name="t" value={token} />
            <button
              type="submit"
              className="flex h-[50px] w-full items-center justify-center rounded-xl bg-[#0f0f0f] text-base font-semibold text-white"
            >
              {WORDS.ask.button}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
