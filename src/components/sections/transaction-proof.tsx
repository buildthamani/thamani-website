"use client";

import Image from "next/image";
import { motion, useInView } from "motion/react";
import { useRef } from "react";
import { AppScreen } from "@/components/ui/app-screen";
import { Reveal } from "@/components/ui/reveal";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Clarity's proof: the transactions screen, and an M-PESA message that slides
 * in and folds into its Kahawa row (about 600 ms, once). With Reduce motion
 * only the row is shown.
 */
export function TransactionProof() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });

  return (
    <Reveal className="mt-[30px] flex flex-col items-center gap-3.5 md:mt-10 md:flex-row md:items-center md:justify-start md:gap-9">
      <AppScreen
        src="/screens/transactions.png"
        alt=""
        aspect="1233/2350"
        className="w-[236px]"
        sizes="236px"
      />
      <div ref={ref} className="flex flex-col items-center gap-[18px] md:items-start">
        <div className="flex w-full max-w-[330px] flex-col items-center gap-2">
          <motion.span
            className="self-start text-[10.5px] font-semibold tracking-[0.06em] text-white/80 uppercase motion-reduce:hidden"
            initial={{ opacity: 0 }}
            animate={inView ? { opacity: 1 } : undefined}
            transition={{ duration: 0.3, ease }}
          >
            M-PESA message
          </motion.span>
          <motion.div
            className="w-full rounded-[18px_18px_18px_4px] bg-white px-[13px] py-[11px] text-left text-[12.5px] leading-[1.45] text-[#111] shadow-[0_6px_18px_rgba(0,0,0,0.12)] motion-reduce:hidden"
            initial={{ opacity: 0, x: -24 }}
            animate={inView ? { opacity: 1, x: 0 } : undefined}
            transition={{ duration: 0.3, ease }}
          >
            QLM4H7XK2P Confirmed. Ksh1,450.00 paid to Kahawa Corner Cafe. on 22/12/26 at 1:10 PM. New M-PESA balance
            is Ksh8,420.00. Transaction cost, Ksh0.00.
          </motion.div>
          <motion.span
            className="text-lg leading-none text-white motion-reduce:hidden"
            aria-hidden="true"
            initial={{ opacity: 0, y: -8 }}
            animate={inView ? { opacity: 1, y: 0 } : undefined}
            transition={{ duration: 0.3, delay: 0.3, ease }}
          >
            ↓
          </motion.span>
          <motion.div
            data-reveal
            role="img"
            aria-label="Kahawa Corner Cafe, Eating out, 1:10 PM, minus KES 1,450.00, no fee"
            className="w-full max-w-[330px] overflow-hidden rounded-[14px] bg-white shadow-[0_10px_26px_rgba(15,15,15,0.16)]"
            style={{ aspectRatio: "1135/268" }}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={inView ? { opacity: 1, y: 0, scale: 1 } : undefined}
            transition={{ duration: 0.3, delay: 0.3, ease }}
          >
            <Image
              src="/screens/transactions.png"
              alt=""
              width={1233}
              height={2673}
              sizes="360px"
              className="block h-auto max-w-none"
              style={{ width: "108.63%", marginLeft: "-4.32%", marginTop: "-160.5%" }}
            />
          </motion.div>
        </div>
        <p className="max-w-[28ch] text-center text-[15px] leading-[1.35] font-semibold text-white md:max-w-[18ch] md:text-left md:text-xl">
          Who you paid, how much, when, and the fee. You don&apos;t have to dig through your inbox for it.
        </p>
      </div>
    </Reveal>
  );
}
