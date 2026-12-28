import { describe, expect, it } from "vitest";
import type { Printer } from "@/lib/database.types";
import { standardTemplate, type TemplateBlock } from "@/lib/printing/template";
import {
  changedTexts,
  editorView,
  MAX_TEXT_LENGTH,
  printersUsing,
  replaceTexts,
  textBlocksOf,
} from "./print-templates";

const printer = (p: Partial<Printer>) =>
  ({ printer_type: "CUCINA", comanda_template_id: null, conto_template_id: null, ...p }) as Printer;

const text = (id: string, value: string): TemplateBlock => ({
  ...standardTemplate("COMANDA").blocks.find((b) => b.type === "text")!,
  id,
  text: value,
} as TemplateBlock);
const row = (id: string): TemplateBlock => ({
  ...standardTemplate("COMANDA").blocks.find((b) => b.type === "row")!,
  id,
});

describe("printersUsing", () => {
  const cassa = printer({ name: "Cassa", printer_type: "CASSA", conto_template_id: "k" });
  const cucina = printer({ name: "Cucina", comanda_template_id: "c", conto_template_id: "k" });
  const bar = printer({ name: "Bar", printer_type: "BAR" });
  const all = [cassa, cucina, bar];

  it("il conto conta solo sulle stampanti di cassa", () => {
    expect(printersUsing(all, "CONTO", "k")).toEqual([cassa]);
  });
  it("la comanda vale per ogni stampante", () => {
    expect(printersUsing(all, "COMANDA", "c")).toEqual([cucina]);
  });
  it("null = stampanti ancora sul layout standard", () => {
    expect(printersUsing(all, "COMANDA", null)).toEqual([cassa, bar]);
    expect(printersUsing(all, "CONTO", null)).toEqual([]);
  });
});

describe("editorView", () => {
  it("si apre su Testi, o su Disposizione se non ci sono testi", () => {
    expect(editorView({ requested: null, canManage: true, hasTexts: true })).toBe("texts");
    expect(editorView({ requested: null, canManage: true, hasTexts: false })).toBe("layout");
  });
  it("l'indirizzo decide, se la vista esiste", () => {
    expect(editorView({ requested: "layout", canManage: true, hasTexts: true })).toBe("layout");
    expect(editorView({ requested: "texts", canManage: true, hasTexts: false })).toBe("texts");
    expect(editorView({ requested: "boh", canManage: true, hasTexts: true })).toBe("texts");
  });
  it("chi modifica solo i testi non arriva mai alla Disposizione", () => {
    expect(editorView({ requested: "layout", canManage: false, hasTexts: true })).toBe("texts");
    expect(editorView({ requested: null, canManage: false, hasTexts: false })).toBe("texts");
  });
});

describe("changedTexts", () => {
  it("solo i blocchi di testo cambiati", () => {
    const saved = [text("a", "Ciao"), row("r"), text("b", "Nota")];
    const draft = [text("a", "Ciao!"), row("r"), text("b", "Nota")];
    expect(changedTexts(saved, draft)).toEqual({ a: "Ciao!" });
    expect(changedTexts(saved, saved)).toEqual({});
  });
  it("textBlocksOf tiene l'ordine", () => {
    expect(textBlocksOf([row("r"), text("b", ""), text("a", "")]).map((b) => b.id)).toEqual([
      "b",
      "a",
    ]);
  });
});

describe("replaceTexts", () => {
  const blocks = [text("a", "Ciao"), row("r")];

  it("cambia solo il testo, il resto resta com'era", () => {
    const res = replaceTexts(blocks, { a: "Buonasera" });
    expect(res).toEqual({ ok: true, blocks: [{ ...blocks[0], text: "Buonasera" }, blocks[1]] });
  });
  it("rifiuta un blocco che non è di testo o che non esiste", () => {
    expect(replaceTexts(blocks, { r: "x" })).toEqual({ ok: false, reason: "foreign" });
    expect(replaceTexts(blocks, { zzz: "x" })).toEqual({ ok: false, reason: "foreign" });
    expect(replaceTexts(blocks, { a: "ok", r: "x" })).toEqual({ ok: false, reason: "foreign" });
  });
  it("rifiuta un testo troppo lungo", () => {
    expect(replaceTexts(blocks, { a: "x".repeat(MAX_TEXT_LENGTH) }).ok).toBe(true);
    expect(replaceTexts(blocks, { a: "x".repeat(MAX_TEXT_LENGTH + 1) })).toEqual({
      ok: false,
      reason: "too_long",
    });
  });
});
