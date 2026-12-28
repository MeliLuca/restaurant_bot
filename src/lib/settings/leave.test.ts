import { describe, expect, it } from "vitest";
import { guardLeaving, leaveSafely, leaveTarget, type LinkClick } from "./leave";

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
const at = (over: Partial<LinkClick>) => leaveTarget(click(over), "http://rms.local/settings/modules");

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
    expect(at({ href: "mailto:a@example.com" })).toBeNull();
    expect(at({ href: "http://[" })).toBeNull();
  });
  it("vale anche per gli indirizzi relativi e completi dell'app", () => {
    expect(at({ href: "?tab=ai" })).toBe("/settings/modules?tab=ai");
    expect(at({ href: "http://rms.local/chat" })).toBe("/chat");
    expect(at({ href: "#tempi" })).toBeNull();
  });
  it("la pagina già aperta, anche con un'ancora, non è un'uscita", () => {
    expect(at({ href: "/settings/modules" })).toBeNull();
    expect(at({ href: "/settings/modules#tempi" })).toBeNull();
    expect(at({ href: "/settings/modules/ai" })).toBe("/settings/modules/ai");
    expect(at({ href: "/settings/modules?tab=ai" })).toBe("/settings/modules?tab=ai");
  });
  it("con una scheda nell'indirizzo, togliere la scheda è un'uscita", () => {
    expect(leaveTarget(click({ href: "/settings/menu" }), "http://rms.local/settings/menu?tab=note")).toBe(
      "/settings/menu",
    );
  });
});

describe("leaveSafely", () => {
  it("senza modifiche in corso va subito", () => {
    let gone = 0;
    leaveSafely(() => gone++);
    expect(gone).toBe(1);
  });
  it("con una guardia attiva chiede a lei; tolta la guardia torna a andare", () => {
    let gone = 0;
    const asked: (() => void)[] = [];
    const release = guardLeaving((go) => asked.push(go));
    leaveSafely(() => gone++);
    expect([gone, asked.length]).toEqual([0, 1]);
    asked[0]();
    expect(gone).toBe(1);
    release();
    leaveSafely(() => gone++);
    expect([gone, asked.length]).toEqual([2, 1]);
  });
  it("con due guardie chiede una volta sola", () => {
    const asked: string[] = [];
    const a = guardLeaving(() => asked.push("a"));
    const b = guardLeaving(() => asked.push("b"));
    leaveSafely(() => {});
    a();
    leaveSafely(() => {});
    b();
    expect(asked).toEqual(["a", "b"]);
  });
});
