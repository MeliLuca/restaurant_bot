import { describe, expect, it } from "vitest";
import {
  CUSTOM_NOTE_MAX,
  joinLineNotes,
  sanitizeCustomNote,
  splitLineNotes,
} from "./custom-note";

describe("sanitizeCustomNote", () => {
  it("trims and collapses whitespace and newlines", () => {
    expect(sanitizeCustomNote("  senza\n  sale  ")).toBe("senza sale");
  });
  it("turns commas into a dash so the note stays one row", () => {
    expect(sanitizeCustomNote("senza sale, ben cotta")).toBe(
      "senza sale - ben cotta",
    );
    expect(sanitizeCustomNote("a ,b,,c")).toBe("a - b - c");
  });
  it("drops leading/trailing commas instead of leaving dashes", () => {
    expect(sanitizeCustomNote(", taglio bimbo ,")).toBe("taglio bimbo");
  });
  it("caps the length", () => {
    const long = "x".repeat(100);
    expect(sanitizeCustomNote(long)).toHaveLength(CUSTOM_NOTE_MAX);
  });
  it("returns empty for blank input", () => {
    expect(sanitizeCustomNote("  , ,  ")).toBe("");
  });
});

describe("splitLineNotes / joinLineNotes", () => {
  const quick = ["Prima", "Ben cotta"];
  it("separates note rapide from the custom text", () => {
    expect(splitLineNotes(["Ben cotta", "senza sale"], quick)).toEqual({
      quick: ["Ben cotta"],
      custom: "senza sale",
    });
  });
  it("joins several unknown notes into one custom text", () => {
    expect(splitLineNotes(["a", "Prima", "b"], quick)).toEqual({
      quick: ["Prima"],
      custom: "a - b",
    });
  });
  it("puts the custom note last and skips it when empty", () => {
    expect(joinLineNotes(["Prima"], " senza, sale ")).toEqual([
      "Prima",
      "senza - sale",
    ]);
    expect(joinLineNotes(["Prima"], "   ")).toEqual(["Prima"]);
  });
  it("does not duplicate a custom note equal to a quick one already picked", () => {
    expect(joinLineNotes(["Prima"], "Prima")).toEqual(["Prima"]);
  });
  it("round-trips", () => {
    const notes = joinLineNotes(["Ben cotta"], "taglio bimbo");
    expect(splitLineNotes(notes, quick)).toEqual({
      quick: ["Ben cotta"],
      custom: "taglio bimbo",
    });
  });
});
