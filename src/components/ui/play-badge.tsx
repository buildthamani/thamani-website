"use client";

import Image from "next/image";
import { PLAY_STORE_URL } from "@/lib/links";
import { trackPlayTap, type PlayTapLocation } from "@/lib/analytics";

/**
 * Google's official "Get it on Google Play" badge. The artwork carries its own
 * transparent padding, so negative margins line its visible edge up with the
 * content around it.
 */
export function PlayBadge({ location, id }: { location: PlayTapLocation; id?: string }) {
  return (
    <a
      id={id}
      href={PLAY_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-play-badge={location}
      onClick={() => trackPlayTap(location)}
      className="inline-block leading-none"
    >
      <Image
        src="/gp-badge.png"
        alt="Get it on Google Play"
        width={646}
        height={250}
        className="-mx-[11px] -my-[15px] h-[92px] w-auto max-w-none md:-mx-3 md:-my-4 md:h-[96px]"
      />
    </a>
  );
}
