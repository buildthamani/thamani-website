"use client";

import { Analytics } from "@vercel/analytics/next";

/**
 * The site's Vercel Web Analytics, with two privacy rules: the unsubscribe
 * page is never recorded (its link carries a personal token), and query
 * strings are dropped from every page view.
 */
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = new URL(event.url);
        if (url.pathname.startsWith("/unsubscribe")) return null;
        url.search = "";
        return { ...event, url: url.toString() };
      }}
    />
  );
}
