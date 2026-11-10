import { pushSessions } from "~/lib/bridge/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = (req: Request) => pushSessions(req);
