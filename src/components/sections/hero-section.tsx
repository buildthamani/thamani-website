"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { PlayBadge } from "@/components/ui/play-badge";
import { AppScreen } from "@/components/ui/app-screen";
import { IPHONE_SECTION_ID } from "@/lib/links";

const ease = [0.22, 1, 0.36, 1] as const;

const SPENDING_ALT =
  "This month's spending in the Thamani Android app: KES 68,620.00 in total, shown as a ring split by category, with Rent at KES 28,000.00 and Food at KES 18,450.00 listed below. A card over the bottom edge reads: Sending and paying cost you KES 386 this month.";

export function HeroSection({ waitlistOn }: { waitlistOn: boolean }) {
  return (
    <section
      data-nav-theme="light"
      data-stack
      className="relative top-0 z-[1] flex flex-col bg-white md:sticky md:top-[var(--pin-top,0px)]"
    >
      <div className="flex flex-col items-center px-5 pt-[82px] text-center md:pt-[118px]">
        {/* Tag */}
        <motion.p
          data-reveal
          className="inline-flex items-center gap-2 rounded-full border border-[#D6E9FF] bg-[#EBF4FF] px-3 py-1.5 text-[12.5px] font-medium text-black"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease }}
        >
          <span className="inline-block h-[7px] w-[7px] rounded-full bg-[#18C994]" aria-hidden="true" />
          On Google Play now <span className="text-[#727472]">·</span>{" "}
          <span className="text-[#727472]">Coming soon to iPhone</span>
        </motion.p>

        {/* Headline */}
        <motion.h1
          data-reveal
          className="mx-auto mt-4 max-w-[12ch] text-[clamp(50px,27px+5.9vw,112px)] leading-[0.95] font-black tracking-[-0.045em] text-[#0f0f0f] select-none md:max-w-[13ch]"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease }}
        >
          Your money is talking. <span className="text-[#0050FF]">Start Listening!</span>
        </motion.h1>

        {/* Lede */}
        <motion.p
          data-reveal
          className="mx-auto mt-3.5 max-w-[34ch] text-base leading-normal text-[#3c3e3c] md:mt-5 md:max-w-[44ch] md:text-[19px]"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2, ease }}
        >
          Thamani turns your M-PESA messages into a clear picture of where your money goes. You don&apos;t have to
          type anything in.
        </motion.p>

        {/* CTAs — Google Play first and louder; the iPhone link is quieter. */}
        <motion.div
          id="hero-cta"
          data-reveal
          className="mt-5 flex flex-col items-center gap-2.5 md:mt-7"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3, ease }}
        >
          <PlayBadge location="hero" id="hero-play" />
          {waitlistOn && (
            <a
              href={`#${IPHONE_SECTION_ID}`}
              className="inline-flex h-9 items-center gap-[5px] rounded-full border border-[#d1d6d2] bg-white px-[11px] text-[13px] font-medium text-[#3c3e3c] md:h-[42px] md:gap-1.5 md:px-4 md:text-[14.5px]"
            >
              <svg
                className="-ml-0.5 h-3.5 w-3.5 shrink-0 md:h-[15px] md:w-[15px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="6" y="2" width="12" height="20" rx="2" />
                <path d="M11 18h2" />
              </svg>
              iPhone? Join the waitlist <span className="text-[#727472]" aria-hidden="true">↓</span>
            </a>
          )}
        </motion.div>

        {/* First app screen: Spending, with the fees card over its lower edge */}
        <motion.div
          data-reveal
          className="mt-[26px] flex flex-col items-center pb-10 md:mt-12 md:pb-16"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease }}
        >
          <div className="relative mb-6">
            <AppScreen
              src="/screens/spending.png"
              alt={SPENDING_ALT}
              aspect="1233/2016"
              className="w-[236px] md:w-[340px]"
              priority
            />
            <div
              className="absolute -right-11 -bottom-[22px] w-[236px] overflow-hidden rounded-xl border border-[#e3e6e3] bg-white shadow-[0_12px_28px_rgba(15,15,15,0.16)] md:-right-[120px] md:-bottom-[26px] md:w-[290px]"
              aria-hidden="true"
            >
              <div className="overflow-hidden" style={{ aspectRatio: "1233/150" }}>
                <Image
                  src="/screens/spending_fees.png"
                  alt=""
                  width={1233}
                  height={2673}
                  sizes="(min-width: 768px) 290px, 236px"
                  className="block h-auto w-full max-w-none"
                  style={{ marginTop: "-199.9%" }}
                />
              </div>
            </div>
          </div>
          <p className="mt-1.5 text-[11.5px] text-[#727472]">Screens from the Android app.</p>
        </motion.div>
      </div>
    </section>
  );
}
