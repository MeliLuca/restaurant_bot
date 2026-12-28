import { describe, expect, it } from "vitest";
import { fakeTemplatesDb } from "./fake-templates-db";
import { writeTemplate } from "./template-save";

// microseconds, as Postgres writes them: a JS Date would lose the last three
const READ = "2026-12-28T14:00:00.123456+00:00";
const row = () => ({ id: "t1", name: "Conto", updated_at: READ, feed_lines: 0 });
type Db = Parameters<typeof writeTemplate>[0];
const save = (db: { client: unknown }, expected: string, fields = { feed_lines: 3 }) =>
  writeTemplate(db.client as Db, "t1", expected, fields);

describe("writeTemplate", () => {
  it("scrive se nessuno ha toccato il modello e restituisce il nuovo updated_at", async () => {
    const db = fakeTemplatesDb([row()]);
    const res = await save(db, READ);
    expect(res).toEqual({ ok: true, updatedAt: db.rows[0].updated_at });
    expect(db.rows[0].updated_at).not.toBe(READ);
    expect(db.rows[0].feed_lines).toBe(3);
  });

  it("la condizione è nella scrittura, con la stringa letta e non una data arrotondata", async () => {
    const db = fakeTemplatesDb([row()]);
    await save(db, READ);
    expect(db.updates[0].filters).toEqual([
      ["id", "t1"],
      ["updated_at", READ],
    ]);
  });

  it("due salvataggi di fila dalla stessa finestra riescono", async () => {
    const db = fakeTemplatesDb([row()]);
    const first = await save(db, READ);
    if (!first.ok) throw new Error("primo salvataggio rifiutato");
    expect((await save(db, first.updatedAt, { feed_lines: 5 })).ok).toBe(true);
    expect(db.rows[0].feed_lines).toBe(5);
  });

  it("cambiato da un altro dispositivo: non scrive nulla", async () => {
    const other = { ...row(), updated_at: "2026-12-28T14:05:00+00:00", feed_lines: 9 };
    const db = fakeTemplatesDb([other]);
    expect(await save(db, READ)).toEqual({ ok: false, reason: "changed" });
    expect(db.rows[0].feed_lines).toBe(9);
  });

  it("eliminato da un altro dispositivo: lo distingue da cambiato", async () => {
    expect(await save(fakeTemplatesDb([]), READ)).toEqual({ ok: false, reason: "deleted" });
  });

  it("nome già usato: non è un conflitto", async () => {
    const db = fakeTemplatesDb([row(), { id: "t2", name: "Altro", updated_at: READ }]);
    const res = await writeTemplate(db.client as unknown as Db, "t1", READ, { name: "Altro" });
    expect(res).toEqual({ ok: false, reason: "name_taken" });
  });
});
