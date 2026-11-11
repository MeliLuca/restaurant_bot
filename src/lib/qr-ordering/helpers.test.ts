import { describe, expect, it } from "vitest";
import {
  OnlinePaymentLockedError,
  lockedMinutes,
  tillErrorText,
  bridgeState,
  newQrToken,
  normalizePublicUrl,
  onlinePaidTotal,
  tableQrUrl,
} from "./helpers";
import { encodeQr, qrSvgPath } from "./qr-encode";
import { webcrypto } from "node:crypto";

// Node 18 has no global Web Crypto (browsers do)
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

describe("bridgeState", () => {
  const now = Date.parse("2026-11-10T20:00:00Z");
  it("never contacted", () => expect(bridgeState(null, now)).toBe("never"));
  it("online within 30 s", () =>
    expect(bridgeState("2026-11-10T19:59:31Z", now)).toBe("online"));
  it("offline after 30 s", () =>
    expect(bridgeState("2026-11-10T19:59:29Z", now)).toBe("offline"));
});

describe("public URL and table link", () => {
  it("drops trailing slashes and spaces", () => {
    expect(normalizePublicUrl("  https://ordina.example.com/ ")).toBe(
      "https://ordina.example.com",
    );
  });
  it("rejects what the DB check would reject", () => {
    expect(normalizePublicUrl("ordina.example.com")).toBeNull();
    expect(normalizePublicUrl("ftp://x.it")).toBeNull();
    expect(normalizePublicUrl("")).toBeNull();
  });
  it("builds public_url/t/token", () => {
    expect(tableQrUrl("https://x.it/", "ab".repeat(16))).toBe(
      `https://x.it/t/${"ab".repeat(16)}`,
    );
    expect(tableQrUrl(null, "abc")).toBeNull();
  });
});

describe("newQrToken", () => {
  it("is 32 lowercase hex chars and not repeated", () => {
    const a = newQrToken();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newQrToken()).not.toBe(a);
  });
});

describe("onlinePaidTotal", () => {
  it("sums only online payments", () => {
    expect(
      onlinePaidTotal([
        { method: "till", amount: 10 },
        { method: "online", amount: 12.5 },
        { method: "online", amount: 3 },
      ]),
    ).toBe(15.5);
  });
});

describe("encodeQr", () => {
  it("picks the smallest version (size = 4v + 17)", () => {
    expect(encodeQr("hi").length).toBe(21); // v1
    // a typical table link: 61 bytes → v4 at level M
    expect(encodeQr(`https://ordina.example.com/t/${"0".repeat(32)}`).length).toBe(33);
  });

  it("draws the three finder patterns", () => {
    const m = encodeQr("https://x.it/t/abc");
    const n = m.length;
    for (const [x0, y0] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      // outer ring dark, ring inside it light, 3×3 core dark
      expect(m[y0][x0]).toBe(true);
      expect(m[y0 + 1][x0 + 1]).toBe(false);
      expect(m[y0 + 3][x0 + 3]).toBe(true);
    }
  });

  it("is deterministic and renders to one SVG path", () => {
    const a = encodeQr("same");
    expect(encodeQr("same")).toEqual(a);
    expect(qrSvgPath(a)).toMatch(/^M\d+,\d+h1v1h-1z/);
  });

  it("refuses text beyond version 40", () => {
    expect(() => encodeQr("x".repeat(3000))).toThrow();
  });
});

describe("online payment locks at the till", () => {
  const now = Date.parse("2026-11-10T20:00:00Z");
  const lock = (over: Partial<{ item_ids: string[]; whole_bill: boolean; locked_until: string }> = {}) => ({
    item_ids: ["a"],
    whole_bill: false,
    locked_until: "2026-11-10T20:04:10Z",
    ...over,
  });

  it("no lock, or an expired one, lets the till charge", () => {
    expect(lockedMinutes(null, "all", now)).toBe(0);
    expect(lockedMinutes(lock({ locked_until: "2026-11-10T19:59:00Z" }), ["a"], now)).toBe(0);
  });

  it("locked lines block only an items payment that includes them", () => {
    expect(lockedMinutes(lock(), ["a", "b"], now)).toBe(5);
    expect(lockedMinutes(lock(), ["b"], now)).toBe(0);
  });

  it("an even share or checkout is blocked by any locked line", () => {
    expect(lockedMinutes(lock(), "all", now)).toBe(5);
    expect(lockedMinutes(lock({ item_ids: [] }), "all", now)).toBe(0);
  });

  it("a whole-bill lock blocks everything", () => {
    expect(lockedMinutes(lock({ item_ids: [], whole_bill: true }), ["z"], now)).toBe(5);
  });

  it("the till toast translates the lock error", () => {
    const t = ((k: string, v?: Record<string, string | number>) => `${k}:${v?.min ?? ""}`) as never;
    expect(tillErrorText(new OnlinePaymentLockedError(3), t, "pos.paymentFailed")).toBe("qr.pos.lockedOnline:3");
    expect(tillErrorText(new Error("boom"), t, "pos.paymentFailed")).toBe("boom");
  });
});
