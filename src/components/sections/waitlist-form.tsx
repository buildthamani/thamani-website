"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { isValidEmail, suggestEmail } from "@/lib/waitlist/email";
import { trackWaitlistJoin } from "@/lib/analytics";

type Message =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "typo"; suggestion: string }
  | { kind: "already" }
  | { kind: "failed" };

const NOTE =
  "You'll get three emails: a welcome, how the setup works, and the link when it's ready. If it takes longer than we expect, we'll send you an update too. You can stop them any time.";

function ErrorIcon() {
  return (
    <svg
      className="mt-px h-4 w-4 shrink-0 stroke-[#C8453B]"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg
      className="mt-px h-4 w-4 shrink-0 stroke-[#0050FF]"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <path d="M12 7.5h.01" />
    </svg>
  );
}

/**
 * The iPhone waitlist form. Every state keeps what the person typed. A join
 * is counted only when the server says the email was saved. The email never
 * goes into a URL, analytics or a log.
 */
export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [joinedAs, setJoinedAs] = useState<string | null>(null);
  const [minHeight, setMinHeight] = useState<number | undefined>();
  // The address a typo suggestion was already shown for: pressing Join again sends it as typed.
  const suggestedFor = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const fieldId = useId();
  const messageId = useId();

  useEffect(() => {
    if (joinedAs) doneRef.current?.focus();
  }, [joinedAs]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;

    const typed = email.trim();
    if (typed === "") {
      setMessage({ kind: "empty" });
      inputRef.current?.focus();
      return;
    }
    if (!isValidEmail(typed)) {
      setMessage({ kind: "invalid" });
      inputRef.current?.focus();
      return;
    }
    const suggestion = suggestEmail(typed);
    if (suggestion && suggestedFor.current !== typed) {
      suggestedFor.current = typed;
      setMessage({ kind: "typo", suggestion });
      return;
    }

    setSending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: typed, company: honeypot }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string };
      if (res.status === 201 && data.status === "joined") {
        if (honeypot === "") trackWaitlistJoin();
        setMinHeight(formRef.current?.offsetHeight);
        setJoinedAs(typed);
      } else if (data.status === "already") {
        setMessage({ kind: "already" });
      } else if (data.status === "invalid") {
        setMessage({ kind: "invalid" });
      } else {
        setMessage({ kind: "failed" });
      }
    } catch {
      setMessage({ kind: "failed" });
    } finally {
      setSending(false);
    }
  }

  function applySuggestion(suggestion: string) {
    setEmail(suggestion);
    setMessage(null);
    suggestedFor.current = null;
    inputRef.current?.focus();
  }

  const fieldInvalid = message?.kind === "empty" || message?.kind === "invalid";

  return (
    <div className="rounded-2xl border border-[#e8e8e8] bg-white p-[18px] md:p-6">
      {joinedAs ? (
        <div className="flex items-center" style={{ minHeight }} aria-live="polite">
          <div className="flex items-start gap-3">
            <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#E6F8F1] text-[#0D6E51]">
              <svg
                className="h-[18px] w-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <div>
              <h3 ref={doneRef} tabIndex={-1} className="text-[17px] font-bold text-[#0f0f0f] outline-none">
                You&apos;re on the list.
              </h3>
              <p className="mt-[3px] text-sm leading-normal text-[#3c3e3c]">
                Your first email is on its way to <b className="break-all text-[#0f0f0f]">{joinedAs}</b>. If you
                can&apos;t find it in a few minutes, check your spam folder.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <form ref={formRef} onSubmit={onSubmit} noValidate method="post" action="/api/waitlist">
          <label htmlFor={fieldId} className="block text-[13px] font-semibold text-[#0f0f0f]">
            Your email
          </label>
          <input
            ref={inputRef}
            id={fieldId}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="name@example.com"
            value={email}
            readOnly={sending}
            onChange={(e) => {
              setEmail(e.target.value);
              if (message?.kind === "empty" || message?.kind === "invalid") setMessage(null);
            }}
            aria-invalid={fieldInvalid || undefined}
            aria-describedby={message ? messageId : undefined}
            className={`mt-[7px] h-[50px] w-full rounded-xl border-[1.5px] bg-white px-3.5 text-base text-[#0f0f0f] outline-none placeholder:text-[#9a9c9a] focus-visible:ring-2 focus-visible:ring-[#0050FF]/30 ${fieldInvalid ? "border-[#C8453B]" : "border-[#d1d6d2] focus:border-[#0050FF]"}`}
          />

          {/* Hidden from people; bots fill it in. */}
          <div className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
            <label>
              Company
              <input
                type="text"
                name="company"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </label>
          </div>

          <div id={messageId} aria-live="polite">
            {message?.kind === "empty" && (
              <p className="mt-[9px] flex items-start gap-[9px] text-[13.5px] leading-[1.45] text-[#9b2c23]">
                <ErrorIcon />
                Enter your email so we know where to send the link.
              </p>
            )}
            {message?.kind === "invalid" && (
              <p className="mt-[9px] flex items-start gap-[9px] text-[13.5px] leading-[1.45] text-[#9b2c23]">
                <ErrorIcon />
                That email doesn&apos;t look complete. Check it and try again.
              </p>
            )}
            {message?.kind === "failed" && (
              <p className="mt-[9px] flex items-start gap-[9px] text-[13.5px] leading-[1.45] text-[#9b2c23]">
                <ErrorIcon />
                We couldn&apos;t add you just now. Your email is still in the box, so check your internet and try
                again.
              </p>
            )}
            {message?.kind === "already" && (
              <p className="mt-[9px] flex items-start gap-[9px] text-[13.5px] leading-[1.45] text-[#2f3130]">
                <InfoIcon />
                You&apos;re already on the list. We&apos;ll email you when Thamani is ready for iPhone.
              </p>
            )}
            {message?.kind === "typo" && (
              <div className="mt-[9px] flex items-start gap-[9px] text-[13.5px] leading-[1.45] text-[#2f3130]">
                <InfoIcon />
                <div>
                  <p>
                    Did you mean <b className="break-all">{message.suggestion}</b>?
                  </p>
                  <button
                    type="button"
                    onClick={() => applySuggestion(message.suggestion)}
                    className="mt-1.5 rounded-md border border-[#D6E9FF] bg-[#EBF4FF] px-2.5 py-1 text-[13px] font-semibold text-[#0050FF]"
                  >
                    Use this email
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={sending}
            aria-disabled={sending || undefined}
            className={`mt-2.5 flex h-[50px] w-full items-center justify-center gap-2.5 rounded-xl text-base font-semibold text-white transition-colors ${sending ? "bg-[#3c3e3c]" : "bg-[#0f0f0f]"}`}
          >
            {sending && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {sending ? "Adding you to the list..." : "Join the waitlist"}
          </button>
          <p className="mt-3 text-[12.5px] leading-normal text-[#727472]">{NOTE}</p>
        </form>
      )}
    </div>
  );
}
