import type { Metadata } from "next";
import { PersistentNav } from "@/components/layout/persistent-nav";
import { FooterSection } from "@/components/sections/footer-section";

export const metadata: Metadata = {
  title: "Careers - Thamani",
  description:
    "Start doing work that matters. Join Thamani — we hire for attitude and psyche, and we care how you think. See our open role and how to apply.",
};

/* ------------------------------------------------------------------ *
 * Swappable bits — change these in one place.
 * ------------------------------------------------------------------ */

// The app candidates analyze in the application brief. Swap this line
// when the featured app changes.
const BRIEF_APP = "Uber";

// Where applications land — the application form.
const APPLY_URL = "https://forms.gle/2zqmTTUZfYKhDbfq6";

/* ------------------------------------------------------------------ */

const role = {
  title: "Product Marketer",
  meta: [
    { label: "Location", value: "Fully Remote" },
    { label: "Type", value: "Part-time / Contract" },
    { label: "Budget", value: "KES 50,000" },
  ],
  intro: [
    "We're looking for a hands-on product marketing & growth manager to help more people discover, understand, and use Thamani.",
    "You'll work closely with the product and engineering teams. This is a practical role where you roll up your sleeves — speak to users, create campaigns, sharpen how we explain the product, and measure what drives growth.",
  ],
  responsibilities: [
    "Build a relationship with our users and understand their financial challenges and why they use Thamani.",
    "Turn shipped product features into simple, useful messages.",
    "Plan and run campaigns across social media, communities, partnerships, and other channels.",
    "Create product content — launch messages, app-store copy, social posts, guides, and website content.",
    "Support the launch of new features.",
    "Find ways to improve app installs, onboarding, regular use, and referrals.",
    "Collect user feedback and share useful insights with the engineering team.",
    "Track campaign results and use the findings to improve future work.",
    "Help build a consistent Thamani brand and voice with the engineering and design team.",
  ],
  lookingFor: [
    "Curiosity (and/or experience) in marketing a digital product, mobile app, or online service.",
    "Strong writing and communication skills.",
    "Ability to explain financial or technical ideas in simple language.",
    "You can plan and run marketing campaigns.",
    "Comfortable using data (like PostHog and Google Analytics) to understand what's working.",
    "Willingness to speak directly with users and learn from them.",
    "Able to work independently and turn ideas into completed work.",
    "A good understanding of the Kenyan market and how people manage money.",
    "Fintech or personal-finance experience helps, but isn't required — we want the right psych and learning ability.",
  ],
  success: [
    "More users discovering and installing Thamani month on month.",
    "More new users completing onboarding and actually using the product.",
    "Better engagement and retention among existing users.",
    "Clearer product messaging.",
    "Consistent delivery and measurement of campaigns.",
    "Useful customer insights reaching the product & engineering team.",
  ],
};

const tasks = [
  {
    n: 1,
    title: "What it does",
    prompt: `Explain ${BRIEF_APP} in one sentence — to someone who's never heard of it and isn't techy.`,
    guide:
      "Strip the product down to its simplest, truest value. No jargon, no feature lists — just what it really does for a person.",
  },
  {
    n: 2,
    title: "One thing you'd change",
    prompt: "In one sentence: what you'd change, and the trade-off you'd accept to do it.",
    guide:
      "Every good decision costs something. We want to see that you understand the cost — not just the idea.",
  },
  {
    n: 3,
    title: "Your next campaign for it",
    prompt: "In one sentence, pitch the campaign — plus a link to something that inspired the idea.",
    guide:
      "Show us how you'd get more people to discover and use it, and where your taste and ideas come from.",
  },
];

const applyHref = APPLY_URL;

function Overline({ children }: { children: React.ReactNode }) {
  return <p className="label-overline text-[#0050FF]">{children}</p>;
}

/** Numbered section header for the scrolling right pane. */
function SectionHeader({ index, title }: { index: string; title: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="font-mono text-sm font-medium text-[#0050FF]/40 tabular-nums">{index}</span>
      <Overline>{title}</Overline>
    </div>
  );
}

function BulletList({ items, dot }: { items: string[]; dot: string }) {
  return (
    <ul className="mt-6 space-y-4">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[0.95rem] leading-relaxed text-foreground/90">
          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function CareersPage() {
  return (
    <div className="flex min-h-screen w-full flex-col justify-between">
      <PersistentNav />

      {/* ============================================================ */}
      {/* SPLIT SCREEN                                                  */}
      {/* ============================================================ */}
      <div className="mx-auto flex w-full max-w-7xl flex-col lg:flex-row">
        {/* ---------------------------------------------------------- */}
        {/* LEFT — fixed / sticky header pane                          */}
        {/* ---------------------------------------------------------- */}
        <aside className="relative flex flex-col justify-center px-6 pt-32 pb-12 sm:px-10 lg:sticky lg:top-0 lg:h-screen lg:w-[45%] lg:py-0 lg:pl-12 lg:pr-14">
          {/* ambient glow */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_50%_at_20%_25%,rgba(0,80,255,0.10),transparent_70%)]"
          />

          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            <span className="inline-flex items-center gap-2 rounded-full border-2 border-[#D6E9FF] bg-[#EBF4FF] px-4 py-1.5">
              <span className="size-1.5 rounded-full bg-[#0050FF]" />
              <span className="label-overline text-[#0050FF]">Careers</span>
            </span>

            <h1 className="mt-7 text-[clamp(2.5rem,1.6rem+3.4vw,4.75rem)] leading-[0.98] font-black tracking-[-0.03em]">
              Start doing work that <span className="text-[#0050FF]">matters</span>.
            </h1>

            <p className="mt-7 max-w-md text-lg leading-relaxed text-muted-foreground">
              We&apos;re small, a little weird, and serious about one thing: helping people feel
              calm about their money. So we hire the way we build — for belief over polish and
              psyche over CVs, because we can grow the skills but not the fire. Our culture is calm
              on purpose: low on drama, high on trust, and a little obsessed with making hard things
              feel simple for the people who use us. (Arsenal allegiances and F1 obsessions
              optional, but you&apos;ll be in good company.)
            </p>

            {/* scroll cue → points to the role pane */}
            <div className="mt-10 hidden items-center gap-3 lg:flex">
              <span className="label-overline text-muted-foreground">One open role</span>
              <span className="h-px w-10 bg-border" />
              <span className="text-muted-foreground">→</span>
            </div>
          </div>
        </aside>

        {/* ---------------------------------------------------------- */}
        {/* RIGHT — scrolling role pane                                */}
        {/* ---------------------------------------------------------- */}
        <div className="border-t border-border px-6 pt-12 pb-24 sm:px-10 lg:w-[55%] lg:border-t-0 lg:border-l lg:px-14 lg:pt-32">
          {/* Role card */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-3xl sm:p-8">
            <span className="font-mono text-sm font-medium text-[#0050FF]/40">01 — Open role</span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{role.title}</h2>

            <dl className="mt-5 flex flex-wrap gap-2.5">
              {role.meta.map((m) => (
                <div
                  key={m.label}
                  className="inline-flex items-baseline gap-1.5 rounded-full bg-secondary px-3.5 py-1.5"
                >
                  <dt className="text-[0.7rem] font-medium tracking-wide text-secondary-foreground/70 uppercase">
                    {m.label}
                  </dt>
                  <dd className="text-sm font-semibold text-secondary-foreground">{m.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 space-y-4 border-t border-border pt-6 text-base leading-relaxed text-foreground/90">
              {role.intro.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>

            <a
              href={applyHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-7 inline-flex items-center justify-center rounded-full bg-[#0050FF] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#EFAA43] hover:text-black"
            >
              Apply for this role
            </a>
          </div>

          {/* Responsibilities */}
          <div className="mt-14">
            <SectionHeader index="02" title="What you'll do" />
            <BulletList items={role.responsibilities} dot="#0050FF" />
          </div>

          {/* What we're looking for */}
          <div className="mt-14">
            <SectionHeader index="03" title="About you" />
            <BulletList items={role.lookingFor} dot="#05D3FF" />
          </div>

          {/* Success */}
          <div className="mt-14">
            <SectionHeader index="04" title="How success is measured" />
            <BulletList items={role.success} dot="#00C853" />
          </div>

          {/* How to apply — blue panel */}
          <div className="relative mt-16 overflow-hidden rounded-3xl bg-[#0050FF] p-7 text-white sm:p-10">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-20 -right-20 size-64 rounded-full bg-[#05D3FF]/25 blur-3xl"
            />
            <div className="relative">
              <p className="label-overline text-[#B8E6FF]">05 — How to apply</p>
              <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
                Show us how you think.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#D6E9FF]">
                No CV needed. Pick one app — <strong className="text-white">{BRIEF_APP}</strong>.
                Everyone in Kenya has an opinion on it, so we can compare answers fairly. Give us
                three sentences.
              </p>

              <div className="mt-8 space-y-4">
                {tasks.map((task) => (
                  <div
                    key={task.n}
                    className="rounded-2xl border border-white/15 bg-white/[0.07] p-5 transition-colors hover:bg-white/[0.12]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0050FF]">
                        {task.n}
                      </span>
                      <h3 className="text-base font-semibold">{task.title}</h3>
                    </div>
                    <p className="mt-3 text-[0.95rem] leading-relaxed font-medium text-white">
                      {task.prompt}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-[#B8E6FF]">{task.guide}</p>
                  </div>
                ))}
              </div>

              <div className="mt-8">
                <a
                  href={applyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#0050FF] transition-colors hover:bg-[#EFAA43] hover:text-black"
                >
                  Apply now
                </a>
              </div>

              <p className="mt-7 text-sm text-[#B8E6FF]">
                We&apos;re reading for how you think, not how polished it is.
              </p>
            </div>
          </div>
        </div>
      </div>

      <FooterSection />
    </div>
  );
}
