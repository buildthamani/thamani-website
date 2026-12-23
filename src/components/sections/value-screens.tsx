"use client";

import { useEffect, useRef, useState } from "react";
import { AppScreen } from "@/components/ui/app-screen";
import { Reveal } from "@/components/ui/reveal";

const screens = [
  {
    label: "Smart categorization · Food",
    caption: "Open Food and see how much went to groceries and how much to eating out.",
    src: "/screens/category_detail.png",
    aspect: "1233/1655",
    imageWidth: 100,
    offsetTop: -73.4,
  },
  {
    label: "Spending insights",
    caption: "See what each category took this month, next to last month.",
    src: "/screens/insights.png",
    aspect: "1060/2120",
    imageWidth: 116.32,
    offsetTop: 0,
  },
  {
    label: "Financial toolkit",
    caption: "Set an amount for the month and see how much of it is left.",
    src: "/screens/budgets.png",
    aspect: "1233/2673",
    imageWidth: 100,
    offsetTop: 0,
  },
];

/** On phone the three screens swipe sideways with dots; on laptop they sit in a row. */
export function ValueScreens() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const cards = Array.from(track.children) as HTMLElement[];
      const left = track.scrollLeft;
      let index = 0;
      let best = Infinity;
      cards.forEach((card, i) => {
        const d = Math.abs(card.offsetLeft - track.offsetLeft - left);
        if (d < best) {
          best = d;
          index = i;
        }
      });
      setActive(index);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <Reveal>
      <div
        ref={trackRef}
        className="-mx-6 mt-[26px] flex snap-x snap-mandatory scroll-px-6 gap-3.5 overflow-x-auto px-6 [scrollbar-width:none] md:mx-0 md:mt-14 md:justify-center md:gap-10 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {screens.map((s) => (
          <div key={s.src} className="flex flex-[0_0_74%] snap-start flex-col gap-2.5 md:flex-[0_0_300px]">
            <AppScreen
              src={s.src}
              alt=""
              aspect={s.aspect}
              imageWidth={s.imageWidth}
              offsetTop={s.offsetTop}
              className="w-full"
              sizes="(min-width: 768px) 300px, 74vw"
            />
            <span className="text-[11px] font-semibold tracking-[0.08em] text-[#727472] uppercase">{s.label}</span>
            <p className="text-left text-[14.5px] leading-[1.35] font-semibold text-[#0f0f0f]">{s.caption}</p>
          </div>
        ))}
      </div>
      <div className="mt-3.5 flex justify-center gap-1.5 md:hidden" aria-hidden="true">
        {screens.map((s, i) => (
          <i
            key={s.src}
            className={`block h-1.5 rounded-full transition-all ${i === active ? "w-4 bg-[#0f0f0f]" : "w-1.5 bg-[#d1d6d2]"}`}
          />
        ))}
      </div>
    </Reveal>
  );
}
