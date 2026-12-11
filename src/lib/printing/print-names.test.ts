import { describe, expect, it } from "vitest";
import { beerSizes, printName } from "./print-names";

describe("printName", () => {
  it("piadine: no 'normale', no salsa rosa, maxi without the dash", () => {
    expect(printName("Saporita + salsa rosa — normale", "Piadine")).toBe("Saporita");
    expect(printName("Gustosa + salsa rosa — maxi", "Piadine")).toBe("Gustosa Maxi");
  });
  it("toast: 'Toast' in front, no salsa rosa", () => {
    expect(printName("Normale + salsa rosa", "Toast")).toBe("Toast Normale");
    expect(printName("Farcito + salsa rosa", "Toast")).toBe("Toast Farcito");
    expect(printName("Speciale", "Toast")).toBe("Toast Speciale");
    expect(printName("Toast Speciale", "Toast")).toBe("Toast Speciale");
  });
  it("piatti unici: no '+ patate…'", () => {
    expect(printName("Obama + patate fritte e salsa rosa", "Piatti unici")).toBe("Obama");
    expect(printName("Madrid + patate fritte", "Piatti unici")).toBe("Madrid");
    expect(printName("Pollo fritto", "Piatti unici")).toBe("Pollo fritto");
  });
  it("bibite: 03/05 become piccola/media after the name", () => {
    expect(printName("03 COCA COLA", "Bibite")).toBe("COCA COLA PICCOLA");
    expect(printName("05 THE LIMONE", "Bibite")).toBe("THE LIMONE MEDIA");
    expect(printName("Coca Cola 03", "Bibite")).toBe("Coca Cola 03");
    expect(printName("COCA ZERO", "Bibite")).toBe("COCA ZERO");
  });
  it("draft beers: Rouge → Rossa, size from the pair", () => {
    const menu = [
      { name: "Leffe Rouge — cl 0,25", codice: "09" },
      { name: "Leffe Rouge — cl 0,33", codice: "10" },
      { name: "FORST 0,20", codice: "1" },
      { name: "FORST 0,40", codice: "2" },
      { name: "Birra + lemon — cl 0,20", codice: "17" },
      { name: "Birra + lemon — cl 0,40", codice: "20" },
      { name: "IPA — cl 0,40", codice: "65" },
      { name: "Birra bionda — lt 1", codice: "13" },
    ];
    const sizes = beerSizes(menu);
    const p = (n: string) => printName(n, "Birre alla spina", sizes.get(n));
    expect(p("Leffe Rouge — cl 0,25")).toBe("Leffe Rossa Piccola");
    expect(p("Leffe Rouge — cl 0,33")).toBe("Leffe Rossa Media");
    expect(p("FORST 0,20")).toBe("FORST PICCOLA");
    expect(p("FORST 0,40")).toBe("FORST MEDIA");
    expect(p("Birra + lemon — cl 0,40")).toBe("Birra + lemon Media");
    expect(p("IPA — cl 0,40")).toBe("IPA — cl 0,40");
    expect(p("Birra bionda — lt 1")).toBe("Birra bionda — lt 1");
  });
});

describe("club sandwich (2026-12-11)", () => {
  it("drops normale and the dash", async () => {
    const { printName } = await import("./print-names");
    expect(printName("Club Sandwich — normale", "Club Sandwich")).toBe("Club Sandwich");
    expect(printName("Club vegetariano — maxi", "Club Sandwich")).toBe("Club vegetariano Maxi");
    expect(printName("Club Sandwich", "Club Sandwich")).toBe("Club Sandwich");
  });
});
