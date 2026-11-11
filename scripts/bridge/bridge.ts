import { BRIDGE_POLL_MS, type PaymentAck, type RoundResult, type SettingsSnapshot } from "@rms/qr-contracts";
import type { CloudClient } from "./cloud";
import { writeBridgeStatus, writePaymentLocks, type Sb } from "./local";
import { processPayment } from "./payments";
import { buildBills, buildMenuSnapshot, loadOpenTables, loadSettings } from "./publish";
import { processRound, type PrintFn } from "./rounds";
import { errorMessage, log, sleep, stableStringify } from "./util";

/** Re-publish the menu at least this often, changed or not (bridge-api.ts). */
export const MENU_REPUBLISH_MS = 5 * 60 * 1000;
/** Rebuilding the menu reads every item: check it for changes this often,
 * not every 2 s cycle. */
export const MENU_CHECK_MS = 15 * 1000;
/** Re-send an unchanged open-table list at least this often (the guest app
 * may have lost it without an error reaching us). */
export const SESSIONS_REPUBLISH_MS = 60 * 1000;
/** Give up re-requesting a comanda whose print call never got an answer. */
const PRINT_RETRY_FOR_MS = 10 * 60 * 1000;
/** Longest pause between cycles while the guest app is unreachable. */
const MAX_BACKOFF_MS = 60 * 1000;

export interface BridgeDeps {
  sb: Sb;
  cloud: CloudClient;
  print: PrintFn;
  pollMs?: number;
  now?: () => number;
  /** tests: settings without touching the live qr_ordering_settings row */
  loadSettings?: (sb: Sb) => Promise<SettingsSnapshot>;
}

export interface CycleReport {
  ok: boolean;
  error: string | null;
  pushed: { settings: boolean; menu: boolean; sessions: number; bills: number };
  rounds: RoundResult[];
  payments: PaymentAck[];
}

/**
 * One sync cycle in the order bridge-api.ts fixes:
 * settings → menu → sessions → bills → pull → apply → ack.
 * Everything the cloud has not confirmed (settings, menu, bills, acks) is
 * kept and re-sent next cycle, so a failed call loses nothing.
 */
export class Bridge {
  private lastSettings: string | null = null;
  private lastMenuVersion: string | null = null;
  private lastMenuPushAt = 0;
  private lastMenuCheckAt = 0;
  private lastSessions: string | null = null;
  private lastSessionsPushAt = 0;
  /** orderId → bill version the cloud has */
  private billVersions = new Map<string, string>();
  private pendingRounds = new Map<string, RoundResult>();
  private pendingPayments = new Map<string, PaymentAck>();
  private printRetries: Array<{ orderId: string; ids: string[]; since: number }> = [];
  private stopped = false;

  constructor(private readonly deps: BridgeDeps) {}

  private now() {
    return this.deps.now?.() ?? Date.now();
  }

  /** Force a full re-publish next cycle (as on start). */
  reset() {
    this.lastSettings = null;
    this.lastMenuVersion = null;
    this.lastMenuPushAt = 0;
    this.lastMenuCheckAt = 0;
    this.lastSessions = null;
    this.lastSessionsPushAt = 0;
    this.billVersions.clear();
  }

  async cycle(): Promise<CycleReport> {
    const { sb, cloud } = this.deps;
    const report: CycleReport = {
      ok: false,
      error: null,
      pushed: { settings: false, menu: false, sessions: 0, bills: 0 },
      rounds: [],
      payments: [],
    };
    let contacted = false;
    try {
      // 1. settings
      const settings = await (this.deps.loadSettings ?? loadSettings)(sb);
      const settingsKey = stableStringify(settings);
      if (settingsKey !== this.lastSettings) {
        await cloud.pushSettings(settings);
        contacted = true;
        this.lastSettings = settingsKey;
        report.pushed.settings = true;
      }

      // 2. menu
      const t = this.now();
      const due = t - this.lastMenuPushAt >= MENU_REPUBLISH_MS;
      if (due || t - this.lastMenuCheckAt >= MENU_CHECK_MS || this.lastMenuVersion === null) {
        const menu = await buildMenuSnapshot(sb);
        this.lastMenuCheckAt = t;
        if (due || menu.version !== this.lastMenuVersion) {
          await cloud.pushMenu(menu);
          contacted = true;
          this.lastMenuVersion = menu.version;
          this.lastMenuPushAt = t;
          report.pushed.menu = true;
        }
      }

      // 3. sessions — the full list, when it changed (or once a minute)
      const tables = await loadOpenTables(sb);
      const sessionsKey = stableStringify(tables);
      const t3 = this.now();
      if (sessionsKey !== this.lastSessions || t3 - this.lastSessionsPushAt >= SESSIONS_REPUBLISH_MS) {
        await cloud.pushSessions(tables);
        contacted = true;
        this.lastSessions = sessionsKey;
        this.lastSessionsPushAt = t3;
        report.pushed.sessions = tables.length;
      }

      // 4. bills whose version changed
      const openIds = tables.map((tb) => tb.orderId);
      for (const id of Array.from(this.billVersions.keys())) {
        if (!openIds.includes(id)) this.billVersions.delete(id);
      }
      const bills = (await buildBills(sb, openIds)).filter(
        (b) => this.billVersions.get(b.orderId) !== b.version,
      );
      if (bills.length) {
        await cloud.pushBills(bills);
        for (const b of bills) this.billVersions.set(b.orderId, b.version);
        report.pushed.bills = bills.length;
      }

      // 5. pull + apply
      await this.retryPrints();
      const pulled = await cloud.pull();
      contacted = true;
      await this.applyPulled(pulled.rounds, pulled.payments, settings, report);
      // what guests are paying right now: the till must not charge it too
      await writePaymentLocks(sb, pulled.locks ?? []);

      // 6. ack (also whatever an earlier cycle could not deliver)
      await this.flushAcks();

      // what we just wrote changed some bills: publish them right away
      if (report.rounds.length || report.payments.length) {
        const touched = await buildBills(sb, openIds);
        const changed = touched.filter((b) => this.billVersions.get(b.orderId) !== b.version);
        if (changed.length) {
          await cloud.pushBills(changed);
          for (const b of changed) this.billVersions.set(b.orderId, b.version);
          report.pushed.bills += changed.length;
        }
      }
      report.ok = true;
    } catch (e) {
      report.error = errorMessage(e);
      // we can't tell what the other side kept (a redeploy, a restored DB):
      // after any failure, publish everything again, as on start
      this.reset();
    }
    await writeBridgeStatus(sb, { contacted, error: report.error });
    return report;
  }

  private async applyPulled(
    rounds: unknown[],
    payments: unknown[],
    settings: SettingsSnapshot,
    report: CycleReport,
  ) {
    const { sb } = this.deps;
    // payments first: money already taken is the one thing never to lose
    for (const raw of payments) {
      try {
        const ack = await processPayment(sb, raw, { settings });
        if (!ack) continue;
        this.pendingPayments.set(ack.paymentId, ack);
        report.payments.push(ack);
        if (ack.status !== "recorded") log("payment", ack.paymentId, ack.status, ack.message ?? "");
      } catch (e) {
        // local DB trouble: no ack, the cloud sends it again next pull
        log("payment not recorded yet:", errorMessage(e));
      }
    }
    for (const raw of rounds) {
      try {
        const result = await processRound(sb, raw, {
          settings,
          print: this.deps.print,
          onPrintRetry: (orderId, ids) =>
            this.printRetries.push({ orderId, ids, since: this.now() }),
        });
        if (!result) continue;
        this.pendingRounds.set(result.roundId, result);
        report.rounds.push(result);
        log(
          "round",
          result.roundId,
          result.status,
          `${result.lines.filter((l) => l.status === "accepted").length}/${result.lines.length}`,
          result.printed ? "printed" : "not printed",
        );
      } catch (e) {
        log("round not applied yet:", errorMessage(e));
      }
    }
  }

  private async flushAcks() {
    if (this.pendingRounds.size === 0 && this.pendingPayments.size === 0) return;
    const rounds = Array.from(this.pendingRounds.values());
    const payments = Array.from(this.pendingPayments.values());
    await this.deps.cloud.ack({ rounds, payments });
    for (const r of rounds) this.pendingRounds.delete(r.roundId);
    for (const p of payments) this.pendingPayments.delete(p.paymentId);
  }

  private async retryPrints() {
    const keep: typeof this.printRetries = [];
    for (const job of this.printRetries) {
      const outcome = await this.deps.print(job.orderId, job.ids).catch(() => ({
        printed: false,
        retry: true,
      }));
      if (outcome.retry && this.now() - job.since < PRINT_RETRY_FOR_MS) keep.push(job);
      else if (outcome.retry) log("gave up printing", job.orderId, job.ids.join(","));
    }
    this.printRetries = keep;
  }

  /** Run cycles until stop(); backs off while the guest app is unreachable. */
  async run(): Promise<void> {
    const base = this.deps.pollMs || BRIDGE_POLL_MS;
    let delay = base;
    let lastError: string | null = null;
    while (!this.stopped) {
      const started = this.now();
      const report = await this.cycle().catch((e) => ({ ok: false, error: errorMessage(e) }) as CycleReport);
      if (report.ok) {
        if (lastError) log("back in contact with the guest app");
        lastError = null;
        delay = base;
      } else {
        if (report.error !== lastError) log("cycle failed:", report.error);
        lastError = report.error;
        delay = Math.min(delay * 2, MAX_BACKOFF_MS);
      }
      const wait = Math.max(0, delay - (this.now() - started));
      await sleep(wait);
    }
  }

  stop() {
    this.stopped = true;
  }
}
