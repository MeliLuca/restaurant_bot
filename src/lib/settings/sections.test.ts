import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { activeSection, canOpen, pageAccess, visibleGroups } from "./sections";

const ids = (p: string[]) => visibleGroups(p).map((g) => g.sections.map((s) => s.id));

describe("visibleGroups", () => {
  it("nessun permesso: solo Generale, gruppi vuoti esclusi", () => {
    expect(ids([])).toEqual([["general"]]);
  });
  it("ordine completo per l'amministratore", () => {
    expect(ids(PERMISSIONS.map((p) => p.key))).toEqual([
      ["general", "staff", "print"],
      ["menu", "availability", "takeaway", "qr"],
      ["tables", "maps", "modules"],
    ]);
  });
  it("solo testi di stampa: Stampa porta a Comande e conti", () => {
    const print = visibleGroups(["edit_print_texts"])[0].sections.find((s) => s.id === "print");
    expect(print?.href).toBe("/settings/print-templates");
  });
  it("con le stampanti, Stampa porta alle Stampanti", () => {
    const print = visibleGroups(["edit_print_texts", "manage_printers"])[0].sections.find(
      (s) => s.id === "print",
    );
    expect(print?.href).toBe("/settings/printers");
  });
  it("menù e sala non aprono più Asporto e Moduli", () => {
    expect(ids(["manage_menu"])).toEqual([["general"], ["menu"]]);
    expect(ids(["manage_floor"])).toEqual([["general"], ["tables", "maps"]]);
  });
  it("i permessi nuovi aprono solo la loro pagina", () => {
    expect(ids(["manage_takeaway"])).toEqual([["general"], ["takeaway"]]);
    expect(ids(["manage_modules"])).toEqual([["general"], ["modules"]]);
  });
});

describe("activeSection", () => {
  it("sezione attiva", () => {
    expect(activeSection("/settings")).toBe("general");
    expect(activeSection("/settings/print-templates/abc")).toBe("print");
    expect(activeSection("/settings/menu")).toBe("menu");
    expect(activeSection("/settings/menuX")).toBeNull();
  });
  it("vale anche per le pagine interne dei moduli", () => {
    expect(activeSection("/settings/modules/smart-floor")).toBe("modules");
  });
});

describe("pageAccess", () => {
  it("ogni pagina ha il suo permesso, anche nella stessa sezione", () => {
    expect(pageAccess("/settings/printers")?.anyOf).toEqual(["manage_printers"]);
    expect(pageAccess("/settings/print-templates")?.anyOf).toEqual([
      "edit_print_texts",
      "manage_printers",
    ]);
    expect(pageAccess("/settings/print-templates/abc")?.anyOf).toEqual([
      "edit_print_texts",
      "manage_printers",
    ]);
    expect(pageAccess("/settings/sconosciuta")).toBeNull();
  });
  it("canOpen: nessun permesso richiesto vale per tutti, altrimenti ne basta uno", () => {
    expect(canOpen({ href: "/settings", anyOf: [] }, [])).toBe(true);
    const texts = pageAccess("/settings/print-templates")!;
    expect(canOpen(texts, ["manage_printers"])).toBe(true);
    expect(canOpen(texts, ["manage_menu"])).toBe(false);
  });
});
