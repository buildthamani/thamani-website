"use client";

import { Reveal } from "@/components/ui/reveal";
import { PlayBadge } from "@/components/ui/play-badge";

export function FreeDaysSection() {
  return (
    <section data-nav-theme="light" className="relative z-[5] bg-white">
      <div className="mx-auto max-w-7xl px-5 py-14 md:px-6 md:py-24">
        <Reveal className="md:mx-auto md:flex md:max-w-[680px] md:flex-col md:items-center md:text-center">
          <h2 className="text-[34px] leading-[1.02] font-extrabold tracking-[-0.035em] text-[#0f0f0f] md:text-[52px]">
            Up to 14 days free
          </h2>
          <div
            className="mt-[18px] flex flex-nowrap items-center gap-[5px] md:justify-center"
            role="img"
            aria-label="Days 1 to 7 free, days 8 to 14 Premium trial, then choose a plan"
          >
            {Array.from({ length: 7 }, (_, i) => (
              <i key={`f${i}`} className="block h-[18px] w-[18px] shrink-0 rounded bg-[#0050FF] md:h-[22px] md:w-[22px]" />
            ))}
            {Array.from({ length: 7 }, (_, i) => (
              <i
                key={`o${i}`}
                className="block h-[18px] w-[18px] shrink-0 rounded border-2 border-[#0050FF] bg-white md:h-[22px] md:w-[22px]"
              />
            ))}
            <i className="ml-1.5 block h-3 w-3 shrink-0 rounded-full bg-[#0f0f0f]" />
          </div>
          <div className="mt-2 flex flex-wrap gap-3.5 text-[11.5px] text-[#3c3e3c] md:justify-center" aria-hidden="true">
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#0050FF]" />
              Free, no account
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-[3px] border-2 border-[#0050FF]" />
              Premium trial, needs a payment method
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-full bg-[#0f0f0f]" />
              Choose a plan
            </span>
          </div>
          <p className="mt-[18px] max-w-[52ch] text-[15px] leading-[1.55] text-[#3c3e3c] md:text-[17px]">
            Your first 7 days are free, with no account needed. The next 7 come with the Premium monthly trial, which
            continues at KES 299 a month on Google Play unless you cancel.
          </p>
          <div className="mt-5 flex">
            <PlayBadge location="free_days" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
