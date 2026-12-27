import { describe, expect, it } from "vitest";
import { formatGuideMoney, formatGuideNumber } from "./guide-format";

describe("guide format helpers", () => {
  it("formats ILS money and plain numbers for the active language", () => {
    expect(formatGuideMoney(1000, "he")).toMatch(/1[,.]000/);
    expect(formatGuideNumber(12.345, "en")).toBe("12.35");
    expect(formatGuideNumber(10, "en")).toBe("10");
  });
});
