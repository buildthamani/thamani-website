import { createWaitlistHandler } from "@/lib/waitlist/handler";
import { getWaitlistMode } from "@/lib/waitlist/mode";
import { RateLimiter } from "@/lib/waitlist/rate-limit";
import { getWaitlistStore } from "@/lib/waitlist/store";

export const dynamic = "force-dynamic";

// 5 tries per caller every 10 minutes.
const limiter = new RateLimiter(5, 10 * 60 * 1000);

export const POST = createWaitlistHandler({ getStore: () => getWaitlistStore(getWaitlistMode()), limiter });
