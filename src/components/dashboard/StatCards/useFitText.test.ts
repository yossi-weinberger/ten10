import { describe, expect, it } from "vitest";
import { fitFontSize, MIN_FIT_FONT_PX } from "./useFitText";

describe("fitFontSize", () => {
  it("keeps the base size when the text fits", () => {
    expect(fitFontSize(120, 200, 30)).toBe(30);
    expect(fitFontSize(200, 200, 30)).toBe(30);
  });

  it("scales down proportionally when the text overflows", () => {
    const size = fitFontSize(240, 200, 30);
    expect(size).toBeLessThan(30);
    expect(size).toBeGreaterThanOrEqual(MIN_FIT_FONT_PX);
    // Scaled text width stays within the available width.
    expect((240 * size) / 30).toBeLessThanOrEqual(200);
  });

  it("never goes below the minimum size", () => {
    expect(fitFontSize(2000, 100, 30)).toBe(MIN_FIT_FONT_PX);
  });

  it("returns the base size for invalid measurements", () => {
    expect(fitFontSize(0, 200, 30)).toBe(30);
    expect(fitFontSize(240, 0, 30)).toBe(30);
    expect(fitFontSize(Number.NaN, 200, 30)).toBe(30);
  });
});
