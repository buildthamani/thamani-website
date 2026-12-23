"use client";

import type { ReactNode } from "react";
import { Reveal } from "@/components/ui/reveal";

const inbox = [
  { from: "M-PESA", initials: "MP", text: "Confirmed. Ksh100.00 paid to Baraka Shuttle Sacco. Transaction cost, Ksh0.00.", mpesa: true },
  { from: "Wanjiku", initials: "W", text: "Are we still on for Sunday?", mpesa: false },
  { from: "M-PESA", initials: "MP", text: "Confirmed. Ksh2,000.00 sent to Mama Wanjiku. Transaction cost, Ksh33.00.", mpesa: true },
  { from: "Kevo", initials: "K", text: "Sent you the photos from Saturday", mpesa: false },
];

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "h-[18px] w-[18px]",
  "aria-hidden": true,
};

const rows: { icon: ReactNode; text: string }[] = [
  {
    icon: (
      <svg {...iconProps}>
        <path d="M4 5h16v11H8l-4 4z" />
        <path d="M8 10h8" />
      </svg>
    ),
    text: "Thamani looks for your M-PESA messages and leaves your personal ones alone.",
  },
  {
    icon: (
      <svg {...iconProps}>
        <rect x="6" y="2" width="12" height="20" rx="2" />
        <path d="M11 18h2" />
      </svg>
    ),
    text: "The record it makes stays on your phone. If you choose to back it up, the backup is encrypted and goes to your own Google Drive.",
  },
  {
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="9" />
        <path d="M6 6l12 12" />
      </svg>
    ),
    text: "We never lend, and we never sell your data.",
  },
];

export function PrivacySection() {
  return (
    <section data-nav-theme="light" className="relative z-[5] bg-[#EBF4FF]">
      <div className="mx-auto max-w-7xl px-5 py-14 md:grid md:grid-cols-2 md:items-start md:gap-20 md:px-6 md:py-24">
        <div>
          <Reveal>
            <h2 className="text-[34px] leading-[1.02] font-extrabold tracking-[-0.035em] text-[#0f0f0f] md:text-[52px]">
              Your money stays your business
            </h2>
          </Reveal>
          <div
            className="mt-5 max-w-[420px] rounded-2xl border border-[#D6E9FF] bg-white py-1.5"
            aria-hidden="true"
          >
            {inbox.map((m, i) => (
              <div
                key={i}
                className={`flex items-start gap-2.5 px-3.5 py-2.5 ${i > 0 ? "border-t border-[#f0f2f0]" : ""} ${m.mpesa ? "" : "opacity-[0.38]"}`}
              >
                <span
                  className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${m.mpesa ? "bg-[#d9f5e6] text-[#0D6E51]" : "bg-[#e6e8e6] text-[#727472]"}`}
                >
                  {m.initials}
                </span>
                <div>
                  <b className="block text-[12.5px] text-[#0f0f0f]">{m.from}</b>
                  <span className="block text-[11.5px] leading-[1.35] text-[#3c3e3c]">{m.text}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <Reveal className="mt-[22px] grid gap-2.5 md:mt-0">
          {rows.map((r) => (
            <div key={r.text} className="flex items-start gap-3.5 rounded-[14px] border border-[#D6E9FF] bg-white p-4">
              <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#EBF4FF] text-[#0050FF]">
                {r.icon}
              </span>
              <p className="text-sm leading-normal text-[#0f0f0f]">{r.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
