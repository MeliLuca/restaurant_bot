import { describe, expect, it } from "vitest";
import { tagChanges } from "./tag-changes";

describe("tagChanges", () => {
  it("writes nothing when the tags are the same, whatever the order", () => {
    expect(tagChanges(["a", "b"], ["b", "a"])).toEqual({ added: [], removed: [] });
  });

  it("gives only the difference", () => {
    expect(tagChanges(["a", "b"], ["b", "c"])).toEqual({ added: ["c"], removed: ["a"] });
  });
});
