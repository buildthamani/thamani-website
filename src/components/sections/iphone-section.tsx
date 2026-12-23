"use client";

import { Reveal } from "@/components/ui/reveal";
import { WaitlistForm } from "@/components/sections/waitlist-form";
import { IPHONE_SECTION_ID, PLAY_STORE_URL } from "@/lib/links";
import { trackPlayTap } from "@/lib/analytics";

export function IphoneSection({ formOn }: { formOn: boolean }) {
  return (
    <section
      id={IPHONE_SECTION_ID}
      data-nav-theme="light"
      className="relative z-[5] scroll-mt-16 bg-[#F5F5F5] md:scroll-mt-[84px]"
    >
      <div className="mx-auto max-w-7xl px-5 py-14 md:grid md:grid-cols-2 md:items-start md:gap-20 md:px-6 md:py-24">
        <Reveal className="md:pt-1.5">
          <p className="text-xs font-semibold tracking-[0.08em] text-[#727472] uppercase">iPhone</p>
          <h2 className="mt-2 text-[34px] leading-[1.02] font-extrabold tracking-[-0.035em] text-[#0f0f0f] md:text-[52px]">
            On iPhone? You&apos;re next.
          </h2>
          <p className="mt-3.5 max-w-[40ch] text-[14.5px] leading-[1.6] text-[#3c3e3c]">
            Thamani is coming soon to iPhone.
          </p>
          <p className="mt-2.5 max-w-[40ch] text-[14.5px] leading-[1.6] text-[#3c3e3c]">
            You&apos;ll set it up on your phone, and from then on it picks up your new M-PESA messages and shows you
            where the money goes.
          </p>
          <div className="mt-[18px] flex flex-wrap items-center gap-2" aria-hidden="true">
            <span className="rounded-full border border-[#d1d6d2] bg-white px-3 py-[7px] text-[13px] font-semibold text-[#0f0f0f]">
              M-PESA message
            </span>
            <span className="text-sm text-[#727472]">→</span>
            <span className="rounded-full border border-[#d1d6d2] bg-white px-3 py-[7px] text-[13px] font-semibold text-[#0f0f0f]">
              Shortcut
            </span>
            <span className="text-sm text-[#727472]">→</span>
            <span className="rounded-full border border-[#0050FF] bg-[#0050FF] px-3 py-[7px] text-[13px] font-semibold text-white">
              Thamani
            </span>
          </div>
        </Reveal>
        <Reveal className="mt-[22px] md:mt-0">
          {formOn && <WaitlistForm />}
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackPlayTap("iphone_section")}
            className="mt-4 inline-block text-[13.5px] font-medium text-[#0050FF]"
          >
            On Android? Get it on Google Play →
          </a>
        </Reveal>
      </div>
    </section>
  );
}
