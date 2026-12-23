"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

/**
 * The site's fade-up (0.8 s, the live easing) for the new sections, once,
 * as they scroll into view. Reduce motion shows them as they are
 * (see [data-reveal] in globals.css).
 */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      data-reveal
      className={className}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
