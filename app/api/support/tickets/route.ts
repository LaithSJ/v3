import { createHandler, listHandler } from "@/lib/support/route";

/** GET: the signed-in customer's tickets (status, search, page). POST: open a ticket (multipart). See lib/support/route.ts. */
export const GET = listHandler;
export const POST = createHandler;
