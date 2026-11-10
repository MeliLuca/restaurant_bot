import { state } from "~/lib/guest/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: Request) => state(req);
