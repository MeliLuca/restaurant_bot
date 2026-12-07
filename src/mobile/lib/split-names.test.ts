import { describe, expect, it } from "vitest";
import { nextSplitSuggestions } from "./split-names";

describe("nextSplitSuggestions", () => {
  it("offers 1..4 on an unsplit table", () => {
    expect(nextSplitSuggestions([])).toEqual(["1", "2", "3", "4"]);
    expect(nextSplitSuggestions([null])).toEqual(["1", "2", "3", "4"]);
  });
  it("skips names already open, case-insensitively", () => {
    expect(nextSplitSuggestions([null, "1", "3"])).toEqual(["2", "4", "5", "6"]);
  });
  it("ignores free-text names", () => {
    expect(nextSplitSuggestions(["Gino", "2"])).toEqual(["1", "3", "4", "5"]);
  });
});
