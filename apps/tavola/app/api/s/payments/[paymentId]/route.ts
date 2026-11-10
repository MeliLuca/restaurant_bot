import { paymentStatus } from "~/lib/guest/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: { paymentId: string } };
export const GET = (req: Request, { params }: Ctx) => paymentStatus(req, params.paymentId);
