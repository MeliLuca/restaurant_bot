import { beforeEach, describe, expect, it, vi } from "vitest";
import { standardTemplate } from "@/lib/printing/template";
import { fakeTemplatesDb } from "@/lib/settings/fake-templates-db";

let db: ReturnType<typeof fakeTemplatesDb>;
vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => db.client }));

import { POST } from "./route";

const READ = "2026-12-28T14:00:00.123456+00:00";
const blocks = standardTemplate("COMANDA").blocks;
const textId = blocks.find((b) => b.type === "text")!.id;
const rowId = blocks.find((b) => b.type === "row")!.id;
const stored = () => ({
  id: "t1",
  name: "Comanda",
  kind: "COMANDA",
  feed_lines: 2,
  blocks: structuredClone(blocks),
  updated_at: READ,
});

async function post(body: unknown) {
  const res = await POST(
    new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  db = fakeTemplatesDb([stored()]);
});

describe("POST /api/print-templates/texts", () => {
  it("cambia il testo e restituisce il nuovo updated_at", async () => {
    const res = await post({ templateId: "t1", updatedAt: READ, texts: { [textId]: "Ciao" } });
    expect(res).toEqual({ status: 200, body: { updatedAt: db.rows[0].updated_at } });
    const saved = db.rows[0].blocks as { id: string; text?: string }[];
    expect(saved.find((b) => b.id === textId)?.text).toBe("Ciao");
  });

  it("scrive solo i blocchi, qualunque altra cosa ci sia nella richiesta", async () => {
    await post({
      templateId: "t1",
      updatedAt: READ,
      texts: { [textId]: "Ciao" },
      name: "Rubato",
      feed_lines: 9,
      blocks: [],
    });
    expect(Object.keys(db.updates[0].fields).sort()).toEqual(["blocks", "updated_at"]);
    expect(db.rows[0]).toMatchObject({ name: "Comanda", feed_lines: 2 });
    const saved = db.rows[0].blocks as unknown[];
    expect(saved).toHaveLength(blocks.length);
  });

  it.each([
    ["riga con dati", rowId],
    ["blocco inesistente", "zzz"],
  ])("rifiuta: %s", async (_, id) => {
    const res = await post({ templateId: "t1", updatedAt: READ, texts: { [id]: "x" } });
    expect(res.status).toBe(400);
    expect(db.updates).toHaveLength(0);
  });

  it("senza updatedAt non scrive", async () => {
    const res = await post({ templateId: "t1", texts: { [textId]: "Ciao" } });
    expect(res.status).toBe(400);
    expect(db.updates).toHaveLength(0);
  });

  it("modello cambiato: 409, anche se il blocco nel frattempo è sparito", async () => {
    db.rows[0].updated_at = "2026-12-28T14:05:00+00:00";
    db.rows[0].blocks = [];
    const res = await post({ templateId: "t1", updatedAt: READ, texts: { [textId]: "Ciao" } });
    expect(res).toMatchObject({ status: 409, body: { reason: "changed" } });
    expect(db.updates).toHaveLength(0);
  });

  it("cambiato tra la lettura e la scrittura: 409 e nulla di sovrascritto", async () => {
    db = fakeTemplatesDb([stored()], (rows) => {
      rows[0].updated_at = "2026-12-28T14:05:00+00:00";
      rows[0].name = "Dell'altro dispositivo";
    });
    const res = await post({ templateId: "t1", updatedAt: READ, texts: { [textId]: "Ciao" } });
    expect(res).toMatchObject({ status: 409, body: { reason: "changed" } });
    expect(db.rows[0].name).toBe("Dell'altro dispositivo");
    expect(JSON.stringify(db.rows[0].blocks)).not.toContain("Ciao");
  });

  it("modello eliminato: 404 con il motivo", async () => {
    db.rows.length = 0;
    const res = await post({ templateId: "t1", updatedAt: READ, texts: { [textId]: "Ciao" } });
    expect(res).toMatchObject({ status: 404, body: { reason: "deleted" } });
  });
});
