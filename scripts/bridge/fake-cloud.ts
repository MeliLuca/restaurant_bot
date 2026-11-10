// In-memory stand-in for the guest app's /api/bridge/* (tests and dev only).
//
//   node scripts/bridge/run.cjs fake-cloud      → http://127.0.0.1:3199
//
// It checks auth exactly as the real app must (token, signature, clock skew),
// validates every body with the contract schemas, and keeps what the bridge
// published. Rounds and payments to hand out are queued with enqueueRound /
// enqueuePayment, or over HTTP (no auth, loopback only):
//   POST /__fake/round    body: Round
//   POST /__fake/payment  body: PaymentRecord
//   GET  /__fake/state    everything received so far
// A round/payment stays in the pull answer until the bridge acks it.

import http from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import {
  AckBody,
  PaymentRecord,
  PushBillsBody,
  PushMenuBody,
  PushSessionsBody,
  PushSettingsBody,
  Round,
  type BillSnapshot,
  type MenuSnapshot,
  type OpenTable,
  type PaymentAck,
  type RoundResult,
  type SettingsSnapshot,
} from "@rms/qr-contracts";
import { verifyBridgeRequest } from "./sign";

export interface FakeCloudState {
  settings: SettingsSnapshot | null;
  menu: MenuSnapshot | null;
  sessions: OpenTable[];
  bills: Map<string, BillSnapshot>;
  pendingRounds: Round[];
  pendingPayments: PaymentRecord[];
  roundResults: Map<string, RoundResult>;
  paymentAcks: Map<string, PaymentAck>;
  /** every call, in order: path + whether auth passed */
  calls: Array<{ path: string; authorized: boolean }>;
}

export interface FakeCloudOptions {
  token: string;
  secret: string;
  port?: number;
  host?: string;
}

export interface FakeCloud {
  url: string;
  state: FakeCloudState;
  enqueueRound(r: Round): void;
  enqueuePayment(p: PaymentRecord): void;
  /** the next `count` /api/bridge calls answer `status` (0 = connection reset) */
  failNext(count: number, status: number): void;
  close(): Promise<void>;
}

const bodies: Record<string, z.ZodTypeAny> = {
  settings: PushSettingsBody,
  menu: PushMenuBody,
  sessions: PushSessionsBody,
  bills: PushBillsBody,
  pull: z.object({}).strict(),
  ack: AckBody,
};

export async function startFakeCloud(opts: FakeCloudOptions): Promise<FakeCloud> {
  const state: FakeCloudState = {
    settings: null,
    menu: null,
    sessions: [],
    bills: new Map(),
    pendingRounds: [],
    pendingPayments: [],
    roundResults: new Map(),
    paymentAcks: new Map(),
    calls: [],
  };
  let failures: { count: number; status: number } = { count: 0, status: 500 };

  const send = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const handleBridge = (name: string, data: unknown) => {
    switch (name) {
      case "settings":
        state.settings = data as SettingsSnapshot;
        return { ok: true };
      case "menu":
        state.menu = data as MenuSnapshot;
        return { ok: true };
      case "sessions": {
        const { tables } = data as PushSessionsBody;
        const before = new Map(state.sessions.map((t) => [t.qrToken, t.orderId]));
        const after = new Map(tables.map((t) => [t.qrToken, t.orderId]));
        let opened = 0;
        let closed = 0;
        before.forEach((orderId, token) => {
          if (after.get(token) !== orderId) closed++;
        });
        after.forEach((orderId, token) => {
          if (before.get(token) !== orderId) opened++;
        });
        state.sessions = tables;
        for (const id of Array.from(state.bills.keys())) {
          if (!tables.some((t) => t.orderId === id)) state.bills.delete(id);
        }
        return { ok: true, opened, closed };
      }
      case "bills":
        for (const b of (data as PushBillsBody).bills) state.bills.set(b.orderId, b);
        return { ok: true };
      case "pull":
        return {
          rounds: state.pendingRounds.slice(0, 20),
          payments: state.pendingPayments,
          serverTime: new Date().toISOString(),
        };
      case "ack": {
        const ack = data as AckBody;
        for (const r of ack.rounds) {
          state.roundResults.set(r.roundId, r);
          state.pendingRounds = state.pendingRounds.filter((x) => x.roundId !== r.roundId);
        }
        for (const p of ack.payments) {
          state.paymentAcks.set(p.paymentId, p);
          if (p.status !== "failed") {
            state.pendingPayments = state.pendingPayments.filter(
              (x) => x.paymentId !== p.paymentId,
            );
          }
        }
        return { ok: true };
      }
    }
    return null;
  };

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const url = new URL(req.url ?? "/", "http://fake");

      if (url.pathname === "/__fake/state" && req.method === "GET") {
        return send(res, 200, {
          ...state,
          bills: Object.fromEntries(state.bills),
          roundResults: Object.fromEntries(state.roundResults),
          paymentAcks: Object.fromEntries(state.paymentAcks),
        });
      }
      if (url.pathname === "/__fake/round" && req.method === "POST") {
        const r = Round.safeParse(JSON.parse(raw || "null"));
        if (!r.success) return send(res, 400, { error: r.error.issues });
        state.pendingRounds.push(r.data);
        return send(res, 200, { ok: true });
      }
      if (url.pathname === "/__fake/payment" && req.method === "POST") {
        const p = PaymentRecord.safeParse(JSON.parse(raw || "null"));
        if (!p.success) return send(res, 400, { error: p.error.issues });
        state.pendingPayments.push(p.data);
        return send(res, 200, { ok: true });
      }

      const m = /^\/api\/bridge\/([a-z]+)$/.exec(url.pathname);
      if (!m || req.method !== "POST" || !(m[1] in bodies)) {
        return send(res, 404, { error: "not_found" });
      }
      const name = m[1];
      const authorized = verifyBridgeRequest(
        {
          authorization: req.headers.authorization,
          timestamp: req.headers["x-bridge-timestamp"] as string | undefined,
          signature: req.headers["x-bridge-signature"] as string | undefined,
        },
        raw,
        opts.token,
        opts.secret,
      );
      state.calls.push({ path: name, authorized });
      if (failures.count > 0) {
        failures.count--;
        if (failures.status === 0) return req.socket.destroy();
        return send(res, failures.status, { error: "injected" });
      }
      if (!authorized) return send(res, 401, { error: "unauthorized" });

      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return send(res, 400, { error: "invalid_json" });
      }
      const parsed = bodies[name].safeParse(json);
      if (!parsed.success) {
        return send(res, 400, { error: "invalid_body", issues: parsed.error.issues.slice(0, 5) });
      }
      send(res, 200, handleBridge(name, parsed.data));
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 3199, opts.host ?? "127.0.0.1", () => resolve());
  });
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://${opts.host ?? "127.0.0.1"}:${port}`,
    state,
    enqueueRound: (r) => state.pendingRounds.push(Round.parse(r)),
    enqueuePayment: (p) => state.pendingPayments.push(PaymentRecord.parse(p)),
    failNext: (count, status) => {
      failures = { count, status };
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

/** `node scripts/bridge/run.cjs fake-cloud` */
export async function serveFromCli(): Promise<void> {
  const { loadEnvFile } = await import("./config");
  const path = await import("node:path");
  loadEnvFile(path.resolve(__dirname, "../../.env.local"));
  const token = process.env.QR_BRIDGE_TOKEN || "dev-bridge-token";
  const secret = process.env.QR_BRIDGE_SECRET || "dev-bridge-secret";
  const fake = await startFakeCloud({ token, secret, port: Number(process.env.FAKE_CLOUD_PORT) || 3199 });
  console.log(`[fake-cloud] listening on ${fake.url}`);
  setInterval(() => {
    const s = fake.state;
    console.log(
      `[fake-cloud] calls=${s.calls.length} sessions=${s.sessions.length} bills=${s.bills.size} menuItems=${s.menu?.items.length ?? 0} pendingRounds=${s.pendingRounds.length} pendingPayments=${s.pendingPayments.length} results=${s.roundResults.size} acks=${s.paymentAcks.size}`,
    );
  }, 10_000).unref();
  await new Promise(() => {});
}
