"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { useId, useRef, useState, type ReactNode } from "react";
import { PlayBadge } from "@/components/ui/play-badge";
import { IPHONE_SECTION_ID } from "@/lib/links";

// Questions about the waitlist show only while the form is on (WAITLIST_FORM).
const allFaqs: { q: string; a: ReactNode; waitlistOnly?: boolean }[] = [
  {
    q: "Is my data safe and private?",
    a: (
      <p>
        Absolutely. Thamani processes everything on your device. Your financial data is never uploaded, stored on
        servers, or shared with anyone — it stays entirely on your phone.
      </p>
    ),
  },
  {
    q: "Is Thamani on iPhone?",
    a: <p>Coming soon.</p>,
  },
  {
    q: "Is Thamani on iPhone?",
    waitlistOnly: true,
    a: (
      <p>
        Coming soon. Join the waitlist and we&apos;ll email you the link when it&apos;s ready.{" "}
        <a href={`#${IPHONE_SECTION_ID}`} className="text-[#7dd1ff]">
          Join the waitlist
        </a>
      </p>
    ),
  },
  {
    q: "How will it work on iPhone?",
    waitlistOnly: true,
    a: (
      <p>
        iPhone apps can&apos;t read your SMS, so you&apos;ll set up a Shortcut that passes your M-PESA messages to
        Thamani. We&apos;ll explain how it works by email before the app is ready. Your record will start from the day
        you set it up, so your earlier messages won&apos;t be in the first version.
      </p>
    ),
  },
  {
    q: "Can the app work offline?",
    a: (
      <p>
        Yes, for everyday use. Your transactions, categories, insights and budgets are there without an internet
        connection. You need the internet to set up Thamani the first time, sign in, back up, start a trial or pay for
        a plan.
      </p>
    ),
  },
  {
    q: "Is there a free trial?",
    a: (
      <>
        <p>Yes. On Android you can get up to 14 days free.</p>
        <p>
          <b>The first 7 days</b> start when you first open Thamani. You don&apos;t need an account, but you&apos;ll
          verify your phone number with a code.
        </p>
        <p>
          <b>The next 7</b> are a free trial of the Premium monthly plan on Google Play. You sign in and add a payment
          method to start it. It replaces any free days you have left, so finish your first 7 before you begin.
        </p>
        <p>
          <b>If you don&apos;t want to pay,</b> cancel in your Google Play subscriptions before the trial ends.
          Otherwise Premium continues at KES 299 a month.
        </p>
        <p>
          <b>When your free days end</b> and you don&apos;t have a plan, Thamani stops reading new messages. You can
          still see everything it already has.
        </p>
      </>
    ),
  },
  {
    q: "Which messages does Thamani support?",
    a: <p>Thamani picks up M-PESA messages automatically. It doesn&apos;t read bank messages for now.</p>,
  },
  {
    q: "Can I export my data?",
    a: (
      <p>
        Yes. You can generate and export financial statements anytime — perfect for personal records or sharing with an
        accountant.
      </p>
    ),
  },
];

export function NewsletterSection({ waitlistOn }: { waitlistOn: boolean }) {
  // With the form on, the waitlist answer replaces the plain "Coming soon." one.
  const faqs = allFaqs.filter((f) =>
    waitlistOn ? !(f.q === "Is Thamani on iPhone?" && !f.waitlistOnly) : !f.waitlistOnly,
  );
  const sectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "start start"],
  });

  const leftY = useTransform(scrollYProgress, [0.2, 0.55], [60, 0]);
  const leftOpacity = useTransform(scrollYProgress, [0.2, 0.5], [0, 1]);
  const rightY = useTransform(scrollYProgress, [0.3, 0.6], [50, 0]);
  const rightOpacity = useTransform(scrollYProgress, [0.3, 0.55], [0, 1]);

  return (
    <section ref={sectionRef} className="relative top-0 z-[5] bg-[#0f0f0f]">
      <div className="relative mx-auto flex max-w-7xl flex-col justify-center px-6 py-24 md:min-h-screen md:py-28">
        <div className="flex flex-col gap-11 md:flex-row md:gap-16 lg:gap-20">
          {/* ── Left: Build Thamani + Description + Subscribe ── */}
          <motion.div data-reveal className="order-2 shrink-0 md:order-1 md:w-[38%]" style={{ y: leftY, opacity: leftOpacity }}>
            <h5 className="leading-[0.9] font-black tracking-[-0.03em] text-white select-none">
              <span
                className="block"
                style={{ fontSize: "clamp(3rem, 2.5rem + 4vw, 6.5rem)" }}
              >
                Build
              </span>
              <span
                className="block text-[#0050FF]"
                style={{ fontSize: "clamp(3rem, 2.5rem + 4vw, 6.5rem)" }}
              >
                Thamani.
              </span>
            </h5>

            <p
              className="mt-6 max-w-sm leading-relaxed font-normal text-white/50"
              style={{ fontSize: "clamp(0.95rem, 0.85rem + 0.35vw, 1.125rem)" }}
            >
              Thamani (swahili for &ldquo;value&rdquo;) is built to 
              make your finances easy, private, and extremely enjoyable.
            </p>

            {/* Closing CTA */}
            <motion.div
              data-reveal
              className="mt-[22px]"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.8,
                delay: 0.3,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <PlayBadge location="closing" />
              {waitlistOn && (
                <a
                  href={`#${IPHONE_SECTION_ID}`}
                  className="mt-3 block text-[13.5px] text-white/75 underline underline-offset-[3px]"
                >
                  On iPhone? Join the waitlist
                </a>
              )}
            </motion.div>
          </motion.div>

          {/* ── Right: FAQ ── */}
          <motion.div data-reveal className="order-1 flex flex-1 flex-col md:order-2" style={{ y: rightY, opacity: rightOpacity }}>
            <h6
              className="leading-[1.1] font-medium tracking-[-0.02em] text-white"
              style={{ fontSize: "clamp(1.5rem, 1.2rem + 1.5vw, 2.25rem)" }}
            >
              Frequently asked
            </h6>

            <div className="mt-6 border-t border-[#e8e8e8]/15">
              {faqs.map((faq) => (
                <div key={faq.q} className="border-b border-white/10">
                  <FaqAccordion q={faq.q} a={faq.a} />
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function FaqAccordion({ q, a }: { q: string; a: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        id={`${id}-q`}
        aria-expanded={open}
        aria-controls={`${id}-a`}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between py-4 text-left"
      >
        <span className="pr-4 text-[0.9rem] font-semibold text-white/85">{q}</span>
        <svg
          className={`h-4 w-4 shrink-0 text-white/40 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      <div
        id={`${id}-a`}
        role="region"
        aria-labelledby={`${id}-q`}
        className="grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden" inert={!open || undefined}>
          <div className="text-[0.82rem] leading-relaxed text-white/45 [&_b]:font-semibold [&_b]:text-white/70 [&>p]:pb-3 [&>p:last-child]:pb-4">
            {a}
          </div>
        </div>
      </div>
    </>
  );
}
