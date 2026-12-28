import { describe, expect, it } from "vitest";
import { leaveTarget, type LinkClick } from "./leave";

const click = (over: Partial<LinkClick>): LinkClick => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  href: "/settings/menu",
  target: null,
  download: false,
  ...over,
});
const at = (over: Partial<LinkClick>) => leaveTarget(click(over), "/settings/modules");

describe("leaveTarget", () => {
  it("un link interno porta via dalla pagina", () => {
    expect(at({})).toBe("/settings/menu");
    expect(at({ target: "_self" })).toBe("/settings/menu");
  });
  it("nuova scheda o scaricamento: la pagina resta aperta, niente avviso", () => {
    expect(at({ button: 1 })).toBeNull();
    expect(at({ metaKey: true })).toBeNull();
    expect(at({ ctrlKey: true })).toBeNull();
    expect(at({ shiftKey: true })).toBeNull();
    expect(at({ altKey: true })).toBeNull();
    expect(at({ target: "_blank" })).toBeNull();
    expect(at({ download: true })).toBeNull();
  });
  it("altri siti: ci pensa il browser", () => {
    expect(at({ href: "https://example.com" })).toBeNull();
    expect(at({ href: "//example.com/x" })).toBeNull();
    expect(at({ href: null })).toBeNull();
  });
  it("la pagina già aperta, anche con un'ancora, non è un'uscita", () => {
    expect(at({ href: "/settings/modules" })).toBeNull();
    expect(at({ href: "/settings/modules#tempi" })).toBeNull();
    expect(at({ href: "/settings/modules/ai" })).toBe("/settings/modules/ai");
    expect(at({ href: "/settings/modules?tab=ai" })).toBe("/settings/modules?tab=ai");
  });
  it("con una scheda nell'indirizzo, togliere la scheda è un'uscita", () => {
    expect(leaveTarget(click({ href: "/settings/menu" }), "/settings/menu?tab=note")).toBe(
      "/settings/menu",
    );
  });
});
