import { webhook } from "~/lib/payments/webhook";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: { provider: string } };
export const POST = (req: Request, { params }: Ctx) => webhook(req, params.provider);
