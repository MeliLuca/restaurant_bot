import type { GuestErrorCode } from "@rms/qr-contracts";

// One error shape for every /api/* answer: GuestError { error: { code, message } }.

export const ERROR_STATUS: Record<GuestErrorCode, number> = {
  unauthorized: 401,
  session_closed: 410,
  module_disabled: 503,
  not_found: 404,
  invalid: 400,
  rate_limited: 429,
  variations_disabled: 403,
  payment_mode_disabled: 403,
  items_locked: 409,
  nothing_to_pay: 409,
  too_many_devices: 409,
  payment_failed: 502,
};

export class ApiError extends Error {
  constructor(
    readonly code: GuestErrorCode,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function errorResponse(code: GuestErrorCode, message: string, headers: Record<string, string> = {}): Response {
  return json({ error: { code, message } }, ERROR_STATUS[code], headers);
}

export function noContent(headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store", ...headers } });
}

/** Wrap a handler: ApiError → GuestError, anything else → 500 (logged). */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e.code, e.message, e.headers);
    console.error("[tavola]", e);
    return json({ error: { code: "invalid", message: "Errore interno" } }, 500);
  }
}

/** Read the raw body with a size cap. */
export async function readText(req: Request, maxBytes: number): Promise<string> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) throw new ApiError("invalid", "Body too large");
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw new ApiError("invalid", "Body too large");
  return text;
}

export function parseJson(text: string): unknown {
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("invalid", "Malformed JSON");
  }
}

export async function readJson(req: Request, maxBytes = 16 * 1024): Promise<unknown> {
  return parseJson(await readText(req, maxBytes));
}

/** Parse with a zod schema or throw invalid. */
export function parseWith<T>(
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: { path: (string | number)[]; message: string }[] } } },
  value: unknown,
): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new ApiError("invalid", i ? `${i.path.join(".") || "body"}: ${i.message}` : "Invalid body");
  }
  return r.data;
}

/** First hop of X-Forwarded-For (the host's proxy sets it), else X-Real-IP. */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}
