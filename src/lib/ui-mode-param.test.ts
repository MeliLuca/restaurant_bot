import { describe, expect, it } from "vitest";
import { searchWithoutUiMode, uiModeFromSearch } from "./ui-mode-param";

describe("uiModeFromSearch", () => {
  it("reads the known modes", () => {
    expect(uiModeFromSearch("?ui=desktop")).toBe("desktop");
    expect(uiModeFromSearch("?a=1&ui=auto")).toBe("auto");
    expect(uiModeFromSearch("?ui=mobile")).toBe("mobile");
  });

  it("ignores a missing or unknown value", () => {
    expect(uiModeFromSearch("")).toBeNull();
    expect(uiModeFromSearch("?ui=")).toBeNull();
    expect(uiModeFromSearch("?ui=tablet")).toBeNull();
  });
});

describe("searchWithoutUiMode", () => {
  it("drops only the ui parameter", () => {
    expect(searchWithoutUiMode("?ui=desktop")).toBe("");
    expect(searchWithoutUiMode("?a=1&ui=desktop&b=2")).toBe("?a=1&b=2");
  });
});
