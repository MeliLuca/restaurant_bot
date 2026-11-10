import { deleteCartLine, updateCartLine } from "~/lib/guest/handlers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: { lineId: string } };
export const PATCH = (req: Request, { params }: Ctx) => updateCartLine(req, params.lineId);
export const DELETE = (req: Request, { params }: Ctx) => deleteCartLine(req, params.lineId);
