"use client";

import { useEffect } from "react";

/**
 * On laptop the stacked sections ([data-stack]) are sticky. A section taller
 * than the screen pins once its bottom reaches the screen, not its top, so
 * the next section never covers content that hasn't been seen.
 */
export function StackPinner() {
  useEffect(() => {
    const pin = () => {
      document.querySelectorAll<HTMLElement>("[data-stack]").forEach((el) => {
        el.style.setProperty("--pin-top", `${Math.min(0, window.innerHeight - el.offsetHeight)}px`);
      });
    };
    pin();
    window.addEventListener("resize", pin);
    window.addEventListener("load", pin);
    const ro = new ResizeObserver(pin);
    document.querySelectorAll("[data-stack]").forEach((el) => ro.observe(el));
    return () => {
      window.removeEventListener("resize", pin);
      window.removeEventListener("load", pin);
      ro.disconnect();
    };
  }, []);

  return null;
}
