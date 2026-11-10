import { sendRound } from "~/lib/guest/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = (req: Request) => sendRound(req);
