// Ordine in pausa: moves unsent lines between the ticket store and the
// database. All of it lives here (not in the component) so it can be tested;
// writes on one target are serialised, so a checkpoint can never overtake a
// pause.
import { useParkedStore } from "@/stores/parked-store";
import { linesFor, useTicketStore, type TicketLine } from "@/stores/ticket-store";
import { keyOfParked, lostClaims, type ParkedOrder } from "./rules";

export interface ParkedApi {
  device: () => string;
  park: (
    key: string,
    lines: TicketLine[],
    covers: number | null,
    keep: boolean,
    claim: string | null,
  ) => Promise<ParkedOrder | null>;
  claim: (id: string, force: boolean) => Promise<ParkedOrder | null>;
  consume: (id: string) => Promise<boolean>;
  discard: (id: string, onlyMine?: boolean) => Promise<void>;
}

/** What was added after `written` was snapshotted */
function addedSince(written: TicketLine[], now: TicketLine[]): TicketLine[] {
  return now.flatMap((l) => {
    const before = written.find((w) => w.lineId === l.lineId)?.quantity ?? 0;
    return l.quantity > before ? [{ ...l, quantity: l.quantity - before }] : [];
  });
}

export function createParkedSync(api: ParkedApi) {
  const chains = new Map<string, Promise<unknown>>();
  const running = new Map<string, number>();
  const lastWriteAt: Record<string, number> = {};
  /** Targets whose lines are on their way to the kitchen: not to be parked */
  const sending = new Set<string>();
  let notifyLost: (key: string) => void = () => {};
  const ticket = () => useTicketStore.getState();
  const parked = () => useParkedStore.getState();
  const rowFor = (key: string) =>
    parked().rows.find((r) => keyOfParked(r) === key) ?? null;
  const wrote = (key: string) => {
    lastWriteAt[key] = Date.now();
  };

  function run<T>(key: string, job: () => Promise<T>): Promise<T> {
    running.set(key, (running.get(key) ?? 0) + 1);
    const next = (chains.get(key) ?? Promise.resolve())
      .catch(() => {})
      .then(job)
      .finally(() => running.set(key, running.get(key)! - 1));
    chains.set(key, next);
    return next;
  }

  /** The database refused: the row was sent, deleted or taken over */
  function lose(key: string) {
    ticket().dropTarget(key);
    notifyLost(key);
  }

  /** The bill was paid or closed elsewhere: nothing can be parked or sent on
   * it, and keeping the lines would repeat the error on every page change */
  function dropIfClosed(key: string, e: unknown) {
    if (e instanceof Error && e.message.includes("ORDER_CLOSED")) {
      ticket().dropTarget(key);
    }
  }

  async function parkNow(key: string): Promise<void> {
    for (;;) {
      if (sending.has(key)) return;
      const { lines, covers } = linesFor(ticket(), key);
      if (lines.length === 0) return;
      // released up front: our own release must not read as a takeover
      const claim = ticket().claims[key] ?? null;
      ticket().setClaim(key, null);
      let row: ParkedOrder | null;
      try {
        row = await api.park(key, lines, covers, false, claim);
      } catch (e) {
        ticket().setClaim(key, claim);
        dropIfClosed(key, e);
        throw e;
      }
      if (!row) return lose(key);
      wrote(key);
      parked().put(row);
      const now = linesFor(ticket(), key).lines;
      ticket().dropTarget(key);
      if (now === lines) return;
      // the row is unclaimed now, so the next write appends: send only the rest
      const rest = addedSince(lines, now);
      if (rest.length) ticket().restoreTarget(key, rest, null);
    }
  }

  async function checkpointNow(key: string): Promise<void> {
    if (sending.has(key)) return;
    const { lines, covers } = linesFor(ticket(), key);
    const claim = ticket().claims[key];
    if (lines.length === 0) {
      if (!claim) return;
      ticket().setClaim(key, null);
      await api.discard(claim, true);
      parked().remove(claim);
      return;
    }
    // without a claim, never write onto a row somebody else parked
    if (!claim && rowFor(key)) return;
    const row = await api.park(key, lines, covers, true, claim ?? null);
    if (!row) {
      if (claim) lose(key);
      return;
    }
    wrote(key);
    parked().put(row);
    if (row.claimed_by === api.device()) ticket().setClaim(key, row.id);
  }

  return {
    /** A write or a send is in flight on this target */
    busy: (key: string) => sending.has(key) || (running.get(key) ?? 0) > 0,

    onLost: (fn: (key: string) => void) => {
      notifyLost = fn;
    },

    /** The send started by `take` is over, whatever its outcome */
    done: (key: string) => {
      sending.delete(key);
    },

    /** Pausa: save and forget locally. Throws (lines intact) when it can't. */
    park: (key: string) => run(key, () => parkNow(key)),

    /** Save without letting go, in case the app dies */
    checkpoint: (keys: string[]) =>
      Promise.all(keys.map((k) => run(k, () => checkpointNow(k)))),

    /** False: someone else holds it (and `force` was not asked) */
    resume: (row: ParkedOrder, force = false) => {
      const key = keyOfParked(row);
      return run(key, async () => {
        if (ticket().claims[key] === row.id) return true;
        const mine = await api.claim(row.id, force);
        if (!mine) return false;
        wrote(key);
        parked().put(mine);
        ticket().restoreTarget(key, mine.lines, mine.covers);
        ticket().setClaim(key, mine.id);
        return true;
      });
    },

    /** Right before a send; call `done` after it. False: another device has
     * it, do not send. */
    take: (key: string) =>
      run(key, async () => {
        sending.add(key);
        const claim = ticket().claims[key];
        if (!claim) return true;
        ticket().setClaim(key, null);
        let ok: boolean;
        try {
          ok = await api.consume(claim);
        } catch (e) {
          ticket().setClaim(key, claim);
          throw e;
        }
        if (ok) parked().remove(claim);
        else ticket().dropTarget(key);
        return ok;
      }),

    discard: (row: ParkedOrder) => {
      const key = keyOfParked(row);
      return run(key, async () => {
        const mine = ticket().claims[key] === row.id;
        await api.discard(row.id);
        parked().remove(row.id);
        if (mine) ticket().dropTarget(key);
      });
    },

    /** Drop what another device took over; returns who, for the notice */
    dropLost(): { key: string; by: string | null }[] {
      const { rows, fetchStartedAt } = parked();
      return lostClaims(
        ticket().claims,
        rows,
        api.device(),
        fetchStartedAt,
        lastWriteAt,
      )
        .filter((key) => !this.busy(key))
        .map((key) => {
          const by = rows.find((r) => r.id === ticket().claims[key])?.claimed_name ?? null;
          ticket().dropTarget(key);
          return { key, by };
        });
    },
  };
}
