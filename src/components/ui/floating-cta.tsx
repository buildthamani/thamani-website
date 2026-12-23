"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { PLAY_STORE_URL, IPHONE_SECTION_ID } from "@/lib/links";
import { trackPlayTap } from "@/lib/analytics";

/**
 * The live round Play button. It appears once the hero's Play badge has
 * scrolled away, and hides while the iPhone section or any other Play badge
 * is on screen, so two Play buttons never show at once.
 */
export function FloatingCTA() {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLAnchorElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!ref.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    setOffset({
      x: ((e.clientX - cx) / (rect.width / 2)) * 8,
      y: ((e.clientY - cy) / (rect.height / 2)) * 8,
    });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const update = () => {
      const heroBadge = document.getElementById("hero-play");
      const hero = heroBadge?.closest("section");
      const iphone = document.getElementById(IPHONE_SECTION_ID);
      if (!heroBadge || !hero) return;

      const inView = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      };
      // Measured from the hero's own top, so it holds while the hero is pinned.
      const pastHeroBadge =
        window.scrollY > heroBadge.getBoundingClientRect().bottom - hero.getBoundingClientRect().top;
      const otherBadgeOnScreen = Array.from(document.querySelectorAll("[data-play-badge]")).some(
        (el) => el !== heroBadge && inView(el),
      );
      const inIphoneSection = iphone ? inView(iphone) : false;

      setVisible(pastHeroBadge && !otherBadgeOnScreen && !inIphoneSection);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <a
      ref={ref}
      href={PLAY_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackPlayTap("floating")}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      aria-label="Get Thamani on Google Play"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className="floating-cta fixed right-8 bottom-8 z-[100] inline-flex h-14 w-14 items-center justify-center rounded-full border-2 border-black bg-[#EFAA43] no-underline shadow-lg hover:scale-105 active:scale-95"
      style={{
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? "auto" : "none",
        transform: `translate(${offset.x}px, ${offset.y}px) scale(${visible ? 1 : 0.85})`,
        transition:
          "opacity 400ms cubic-bezier(0.22, 1, 0.36, 1), transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <svg className="h-5 w-5 text-black" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.199l2.302 2.302-2.302 2.302L15.396 12l2.302-2.302zM5.864 2.658L16.8 9.99l-2.302 2.302L5.864 3.658z" />
      </svg>
    </a>
  );
}
