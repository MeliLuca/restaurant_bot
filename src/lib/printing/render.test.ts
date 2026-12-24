import { describe, expect, it } from "vitest";
import { encodeDoc } from "./render";

const tail = (cut: boolean, feedLines = 0) =>
  encodeDoc({ lines: [], feedLines, cut }).subarray(7).toString("hex");

describe("paper after the last row", () => {
  it("cutting: one line, then the cut", () => {
    expect(tail(true)).toBe("1b6401" + "1d564200");
  });

  it("the template's own extra lines still add up", () => {
    expect(tail(true, 2)).toBe("1b6402" + "1b6401" + "1d564200");
  });

  it("tear-off by hand keeps three lines", () => {
    expect(tail(false)).toBe("1b6403");
  });
});
