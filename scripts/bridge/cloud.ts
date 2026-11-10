import { z } from "zod";
import {
  BridgeOk,
  PullResponse,
  PushSessionsResponse,
  type AckBody,
  type BillSnapshot,
  type MenuSnapshot,
  type OpenTable,
  type SettingsSnapshot,
} from "@rms/qr-contracts";
import { bridgeHeaders } from "./sign";
import { errorMessage, sleep } from "./util";

export class CloudError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the request never got an answer */
    readonly status: number,
  ) {
    super(message);
    this.name = "CloudError";
  }
}

export interface CloudOptions {
  baseUrl: string;
  token: string;
  secret: string;
  /** attempts per call, network errors and 5xx only (default 3) */
  attempts?: number;
  /** first retry delay, doubled each time (default 300 ms) */
  backoffMs?: number;
  timeoutMs?: number;
}

/**
 * Signed POSTs to the guest app's /api/bridge/*. Retries network errors and
 * 5xx with backoff; 4xx are final (a 401 won't fix itself). Always throws
 * CloudError, never anything else, so the loop can log it and move on.
 */
export class CloudClient {
  constructor(private readonly opts: CloudOptions) {}

  async post<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
    const attempts = this.opts.attempts ?? 3;
    let delay = this.opts.backoffMs ?? 300;
    let last: CloudError = new CloudError("no attempt made", 0);
    for (let i = 0; i < attempts; i++) {
      if (i > 0) {
        await sleep(delay);
        delay *= 2;
      }
      try {
        return await this.once(path, body, schema);
      } catch (e) {
        last = e instanceof CloudError ? e : new CloudError(errorMessage(e), 0);
        if (last.status >= 400 && last.status < 500) throw last;
      }
    }
    throw last;
  }

  private async once<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
    const raw = JSON.stringify(body);
    let res: Response;
    try {
      res = await fetch(`${this.opts.baseUrl}/api/bridge/${path}`, {
        method: "POST",
        headers: bridgeHeaders(this.opts.token, this.opts.secret, raw),
        body: raw,
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 15_000),
      });
    } catch (e) {
      const cause = (e as { cause?: unknown }).cause;
      throw new CloudError(
        `${path}: ${errorMessage(e)}${cause ? ` (${errorMessage(cause)})` : ""}`,
        0,
      );
    }
    const text = await res.text().catch(() => "");
    if (!res.ok) {
      throw new CloudError(`${path}: HTTP ${res.status} ${text.slice(0, 200)}`, res.status);
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new CloudError(`${path}: response is not JSON`, 502);
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new CloudError(`${path}: unexpected response (${parsed.error.issues[0]?.message})`, 502);
    }
    return parsed.data;
  }

  pushSettings(s: SettingsSnapshot) {
    return this.post("settings", s, BridgeOk);
  }
  pushMenu(m: MenuSnapshot) {
    return this.post("menu", m, BridgeOk);
  }
  pushSessions(tables: OpenTable[]) {
    return this.post("sessions", { tables }, PushSessionsResponse);
  }
  pushBills(bills: BillSnapshot[]) {
    return this.post("bills", { bills }, BridgeOk);
  }
  /** Rounds/payments are parsed one by one by the caller (a malformed one
   * must not block the rest), so only the envelope is checked here. */
  pull() {
    return this.post(
      "pull",
      {},
      PullResponse.extend({
        rounds: z.array(z.unknown()),
        payments: z.array(z.unknown()),
      }),
    );
  }
  ack(body: AckBody) {
    return this.post("ack", body, BridgeOk);
  }
}
