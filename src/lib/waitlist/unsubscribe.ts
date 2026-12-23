// Signed unsubscribe tokens. A token names the signup's row id, never the
// email, so the link carries nothing private: `<id>.<HMAC-SHA256>`.

import { createHmac, timingSafeEqual } from "node:crypto";

function signature(id: number, secret: string): string {
  return createHmac("sha256", secret).update(`waitlist-unsubscribe:v1:${id}`).digest("base64url");
}

export function createUnsubscribeToken(id: number, secret: string): string {
  return `${id}.${signature(id, secret)}`;
}

/** The signup id for a valid token, or null. */
export function verifyUnsubscribeToken(token: string | null | undefined, secret: string): number | null {
  if (!token) return null;
  const match = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/.exec(token.trim());
  if (!match) return null;
  const id = Number(match[1]);
  const expected = Buffer.from(signature(id, secret));
  const given = Buffer.from(match[2]);
  return expected.length === given.length && timingSafeEqual(expected, given) ? id : null;
}

/** The page with one Unsubscribe button (the link at the bottom of each email). */
export function unsubscribePageUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/unsubscribe?t=${encodeURIComponent(token)}`;
}

/** The one-click endpoint named in the List-Unsubscribe header (RFC 8058). */
export function unsubscribeOneClickUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/api/unsubscribe?t=${encodeURIComponent(token)}`;
}

/** A keyed hash of a visitor's address, for the shared rate limit. */
export function hashForRateLimit(address: string, secret: string): string {
  return createHmac("sha256", secret).update(`waitlist-rate:v1:${address}`).digest("base64url");
}
