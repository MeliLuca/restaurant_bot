import { beforeEach, describe, expect, it, vi } from "vitest";
import { DbError } from "@/lib/db-error";
import { errorText } from "./error-text";

const t = (key: string) => key;

describe("errorText", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("turns database codes into words, never showing the raw text", () => {
    const dup = new DbError({
      code: "23505",
      message: 'duplicate key value violates unique constraint "tables_name_key"',
    });
    expect(errorText(dup, t)).toBe("settingsUi.errDuplicate");
    expect(errorText(new DbError({ code: "23514", message: "x" }), t)).toBe(
      "settingsUi.errInvalid",
    );
    expect(errorText(new DbError({ code: "PGRST116", message: "x" }), t)).toBe(
      "settingsUi.errGone",
    );
  });

  it("uses the words of the caller when it knows better", () => {
    const error = { code: "23503", message: "x" };
    expect(errorText(new DbError(error), t)).toBe("settingsUi.errLinked");
    expect(errorText(new DbError(error, { "23503": "settingsUi.errRoleInUse" }), t)).toBe(
      "settingsUi.errRoleInUse",
    );
    // another refusal is not about being in use
    expect(
      errorText(
        new DbError({ code: "42501", message: "x" }, { "23503": "settingsUi.errRoleInUse" }),
        t,
      ),
    ).toBe("settingsUi.errRefused");
  });

  it("says the server cannot be reached", () => {
    expect(
      errorText(new DbError({ code: "", message: "TypeError: Failed to fetch" }), t),
    ).toBe("settingsUi.errOffline");
    expect(errorText(new TypeError("Failed to fetch"), t)).toBe("settingsUi.errOffline");
  });

  it("keeps sentences written for people", () => {
    expect(
      errorText(new DbError({ code: "P0001", message: "La mappa non esiste più" }), t),
    ).toBe("La mappa non esiste più");
    expect(errorText(new Error("Stampante spenta"), t)).toBe("Stampante spenta");
  });

  it("falls back on anything it does not know", () => {
    expect(errorText(new DbError({ code: "XX000", message: "x" }), t, "no")).toBe("no");
    expect(errorText(new DbError({ message: "<html>502</html>" }), t, "no")).toBe("no");
    expect(errorText(new TypeError("a.b is undefined"), t, "no")).toBe("no");
    expect(errorText("boom", t)).toBe("common.somethingWrong");
  });

  it("leaves the raw error in the console", () => {
    const e = new DbError({ code: "23505", message: "x" });
    errorText(e, t);
    expect(console.error).toHaveBeenCalledWith(e);
  });
});
