import { after } from "next/server";
import { getBackend } from "@/lib/waitlist/backend";
import { createWaitlistHandler } from "@/lib/waitlist/handler";

export const dynamic = "force-dynamic";

// The welcome email goes out after the response, so joining stays quick.
export const POST = createWaitlistHandler({ getBackend: () => getBackend(), defer: (task) => after(task) });
