import { beforeEach, describe, expect, it } from "vitest";
import { useParkedStore } from "@/stores/parked-store";
import { useTicketStore } from "@/stores/ticket-store";
import type { ParkedOrder } from "./rules";
import { row } from "./row-fixture";
import { createParkedSync, type ParkedApi } from "./sync";

const ticket = useTicketStore.getState();
const parked = useParkedStore.getState();
const t = () => useTicketStore.getState();
const dish = { id: "m-x", name: "Margherita", price: 6 };
const KEY = "t:A:";

function fake(over: Partial<ParkedApi> = {}) {
  const calls: { key: string; qty: number[]; keep: boolean; claim: string | null }[] = [];
  const api: ParkedApi = {
    device: () => "me",
    park: async (key, lines, _c, keep, claim) => {
      calls.push({ key, qty: lines.map((l) => l.quantity), keep, claim });
      return row({ lines, claimed_by: keep ? "me" : null });
    },
    claim: async () => row({ claimed_by: "me", covers: 2, lines: [
      { lineId: "old", menuItemId: "m-x", name: "n", unitPrice: 6, quantity: 2, modifiers: [] },
    ] }),
    consume: async () => true,
    discard: async () => {},
    ...over,
  };
  return { sync: createParkedSync(api), calls };
}

function addOnA() {
  t().setTable("A", "T1");
  t().addItem(dish);
}

beforeEach(() => {
  useTicketStore.setState(ticket, true);
  useParkedStore.setState(parked, true);
});

describe("park", () => {
  it("salva e svuota ogni copia locale", async () => {
    const { sync, calls } = fake();
    addOnA();
    await sync.park(KEY);
    expect(calls).toEqual([{ key: KEY, qty: [1], keep: false, claim: null }]);
    expect(t().lines).toEqual([]);
    expect(useParkedStore.getState().rows).toHaveLength(1);
  });

  it("fallita: righe e claim intatti", async () => {
    const { sync } = fake({ park: async () => { throw new Error("offline"); } });
    addOnA();
    t().setClaim(KEY, "p1");
    await expect(sync.park(KEY)).rejects.toThrow("offline");
    expect(t().lines).toHaveLength(1);
    expect(t().claims[KEY]).toBe("p1");
  });

  it("un piatto aggiunto durante la scrittura viene salvato, non perso né doppiato", async () => {
    const qty: number[][] = [];
    const { sync } = fake({
      park: async (_k, lines) => {
        qty.push(lines.map((l) => l.quantity));
        if (qty.length === 1) t().addItem(dish);
        return row({ lines });
      },
    });
    addOnA();
    await sync.park(KEY);
    expect(qty).toEqual([[1], [1]]);
    expect(t().lines).toEqual([]);
  });
});

describe("checkpoint", () => {
  it("senza riga la crea e prende il claim", async () => {
    const { sync, calls } = fake();
    addOnA();
    await sync.checkpoint([KEY]);
    expect(calls[0].keep).toBe(true);
    expect(t().claims[KEY]).toBe("p1");
    expect(t().lines).toHaveLength(1);
  });

  it("non scrive sopra una riga non ripresa", async () => {
    const { sync, calls } = fake();
    useParkedStore.getState().put(row());
    addOnA();
    await sync.checkpoint([KEY]);
    expect(calls).toEqual([]);
  });

  it("righe riprese e poi tolte tutte: scarta la riga", async () => {
    const discarded: string[] = [];
    const { sync } = fake({ discard: async (id) => { discarded.push(id); } });
    t().setTable("A", "T1");
    t().setClaim(KEY, "p1");
    await sync.checkpoint([KEY]);
    expect(discarded).toEqual(["p1"]);
    expect(t().claims[KEY]).toBeUndefined();
  });
});

describe("resume, take, dropLost", () => {
  it("due riprese insieme non raddoppiano le righe", async () => {
    const { sync } = fake();
    t().setTable("A", "T1");
    await Promise.all([sync.resume(row()), sync.resume(row())]);
    expect(t().lines.map((l) => l.quantity)).toEqual([2]);
    expect(t().draftCovers[KEY]).toBe(2);
  });

  it("senza claim si invia come sempre", async () => {
    const { sync } = fake({ consume: async () => { throw new Error("no"); } });
    addOnA();
    expect(await sync.take(KEY)).toBe(true);
  });

  it("claim perso al momento dell'invio: non invia e scarta", async () => {
    const { sync } = fake({ consume: async () => false });
    addOnA();
    t().setClaim(KEY, "p1");
    expect(await sync.take(KEY)).toBe(false);
    expect(t().lines).toEqual([]);
  });

  it("un refetch vecchio non scarta nulla, uno di un altro titolare sì", async () => {
    const { sync } = fake();
    t().setTable("A", "T1");
    await sync.resume(row());
    const load = (rows: ParkedOrder[], fetchStartedAt: number) =>
      useParkedStore.setState({ rows, fetchStartedAt, loaded: true });
    load([], 1);
    expect(sync.dropLost()).toEqual([]);
    expect(t().lines).toHaveLength(1);
    load([row({ claimed_by: "you", claimed_name: "Bruno" })], 1);
    expect(sync.dropLost()).toEqual([{ key: KEY, by: "Bruno" }]);
    expect(t().lines).toEqual([]);
  });
});

describe("claim perso, invio in corso", () => {
  it("un checkpoint rifiutato scarta le righe e lo dice", async () => {
    const lost: string[] = [];
    const { sync } = fake({ park: async () => null });
    sync.onLost((k) => lost.push(k));
    addOnA();
    t().setClaim(KEY, "p1");
    await sync.checkpoint([KEY]);
    expect(t().lines).toEqual([]);
    expect(t().claims[KEY]).toBeUndefined();
    expect(lost).toEqual([KEY]);
  });

  it("la pausa di chi ha perso il claim non unisce: dice di quale riga", async () => {
    const claims: (string | null)[] = [];
    const { sync } = fake({ park: async (_k, _l, _c, _keep, claim) => { claims.push(claim); return null; } });
    addOnA();
    t().setClaim(KEY, "p1");
    await sync.park(KEY);
    expect(claims).toEqual(["p1"]);
    expect(t().lines).toEqual([]);
  });

  it("durante l'invio né pausa né checkpoint scrivono le righe", async () => {
    const { sync, calls } = fake();
    addOnA();
    await sync.take(KEY);
    await sync.park(KEY);
    await sync.checkpoint([KEY]);
    expect(calls).toEqual([]);
    expect(t().lines).toHaveLength(1);
    sync.done(KEY);
    await sync.park(KEY);
    expect(calls).toHaveLength(1);
  });
});

describe("invio dopo scritture in coda", () => {
  it("pausa in coda davanti all'invio: sul ticket non resta nulla da inviare", async () => {
    const { sync } = fake();
    addOnA();
    await Promise.all([sync.park(KEY), sync.take(KEY)]);
    expect(t().lines).toEqual([]);
  });

  it("ripresa in coda davanti all'invio: le righe riprese sono sul ticket", async () => {
    const { sync } = fake();
    addOnA();
    await Promise.all([sync.resume(row()), sync.take(KEY)]);
    // 2 resumed + 1 local of the same dish: one row
    expect(t().lines.map((l) => l.quantity)).toEqual([3]);
  });

  it("conto chiuso altrove: le righe non restano a dare errore a ogni pagina", async () => {
    const { sync } = fake({ park: async () => { throw new Error("ORDER_CLOSED"); } });
    addOnA();
    await expect(sync.park(KEY)).rejects.toThrow("ORDER_CLOSED");
    expect(t().lines).toEqual([]);
  });
});
