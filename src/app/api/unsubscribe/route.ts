import { getSending } from "@/lib/waitlist/backend";
import { createUnsubscribeHandlers } from "@/lib/waitlist/unsubscribe-handler";

export const dynamic = "force-dynamic";

export const { POST, GET } = createUnsubscribeHandlers({
  getStore: () => {
    const { store, config } = getSending();
    return { store, secret: config.secret };
  },
});
