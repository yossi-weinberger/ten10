import { describe, expect, it } from "vitest";
import {
  HALACHA_TABS,
  validateGuideSearch,
  validateHalachaSearch,
} from "./search";

describe("validateGuideSearch", () => {
  it("accepts a normalized lowercase section id", () => {
    expect(validateGuideSearch({ s: "opening-balance" })).toEqual({
      s: "opening-balance",
    });
    expect(validateGuideSearch({ s: "a" })).toEqual({ s: "a" });
    expect(validateGuideSearch({ s: "section1" })).toEqual({ s: "section1" });
  });

  it("returns an empty object for empty or missing queries", () => {
    expect(validateGuideSearch({})).toEqual({});
    expect(validateGuideSearch({ s: "" })).toEqual({});
    expect(validateGuideSearch({ s: undefined })).toEqual({});
    expect(validateGuideSearch({ s: null })).toEqual({});
  });

  it("rejects non-string and malformed section ids", () => {
    expect(validateGuideSearch({ s: 3 })).toEqual({});
    expect(validateGuideSearch({ s: true })).toEqual({});
    expect(validateGuideSearch({ s: ["opening-balance"] })).toEqual({});
    expect(validateGuideSearch({ s: "Opening-Balance" })).toEqual({});
    expect(validateGuideSearch({ s: "has_underscore" })).toEqual({});
    expect(validateGuideSearch({ s: "has space" })).toEqual({});
    expect(validateGuideSearch({ s: "<script>" })).toEqual({});
    expect(validateGuideSearch({ s: "path/../x" })).toEqual({});
  });

  it("rejects section ids longer than 40 characters", () => {
    const tooLong = "a".repeat(41);
    const atLimit = "a".repeat(40);
    expect(validateGuideSearch({ s: tooLong })).toEqual({});
    expect(validateGuideSearch({ s: atLimit })).toEqual({ s: atLimit });
  });

  it("ignores unrelated search keys and preserves only s", () => {
    expect(
      validateGuideSearch({ s: "faq", tab: "expenses", extra: "x" }),
    ).toEqual({ s: "faq" });
  });
});

describe("validateHalachaSearch", () => {
  it("accepts every known Halacha tab", () => {
    for (const tab of HALACHA_TABS) {
      expect(validateHalachaSearch({ tab })).toEqual({ tab });
    }
  });

  it("returns an empty object for empty or unknown tabs", () => {
    expect(validateHalachaSearch({})).toEqual({});
    expect(validateHalachaSearch({ tab: "" })).toEqual({});
    expect(validateHalachaSearch({ tab: "nope" })).toEqual({});
    expect(validateHalachaSearch({ tab: "Expenses" })).toEqual({});
    expect(validateHalachaSearch({ tab: 1 })).toEqual({});
    expect(validateHalachaSearch({ tab: null })).toEqual({});
  });

  it("ignores unrelated keys when tab is valid", () => {
    expect(
      validateHalachaSearch({ tab: "expenses", s: "opening-balance" }),
    ).toEqual({ tab: "expenses" });
  });

  it("exposes a stable Halacha tab list", () => {
    expect([...HALACHA_TABS]).toEqual([
      "introduction",
      "principles",
      "faq",
      "tithes",
      "income",
      "expenses",
      "chomesh",
    ]);
  });
});
