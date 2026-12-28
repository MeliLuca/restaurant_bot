import { describe, expect, it } from "vitest";
import { currentTab, tabHref } from "./tabs";

const TABS = ["items", "categories"] as const;

describe("currentTab", () => {
  it("reads a known tab from the address", () => {
    expect(currentTab("categories", TABS)).toBe("categories");
  });

  it("falls back to the first tab when missing or unknown", () => {
    expect(currentTab(null, TABS)).toBe("items");
    expect(currentTab("nope", TABS)).toBe("items");
  });
});

describe("tabHref", () => {
  it("leaves the first tab on the plain page address", () => {
    expect(tabHref("/settings/menu", "items", TABS)).toBe("/settings/menu");
    expect(tabHref("/settings/menu", "categories", TABS)).toBe(
      "/settings/menu?tab=categories",
    );
  });
});
