// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { stubMatchMedia } from "./guide-help-match-media";

describe("GuideHelpSheet matchMedia stub", () => {
  it("desktop mode matches OpeningBalanceModal's min-width query", () => {
    stubMatchMedia({ desktop: true });
    expect(window.matchMedia("(min-width: 768px)").matches).toBe(true);
    expect(window.matchMedia("(max-width: 767px)").matches).toBe(false);
    vi.unstubAllGlobals();
  });

  it("mobile-modal mode matches nothing (focus.test desktop=false)", () => {
    stubMatchMedia({ desktop: false });
    expect(window.matchMedia("(min-width: 768px)").matches).toBe(false);
    expect(window.matchMedia("(max-width: 767px)").matches).toBe(false);
    vi.unstubAllGlobals();
  });

  it("touch mobile matches max-width and coarse pointer", () => {
    stubMatchMedia({ touch: true });
    expect(window.matchMedia("(max-width: 767px)").matches).toBe(true);
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true);
    expect(window.matchMedia("(hover: none)").matches).toBe(true);
    vi.unstubAllGlobals();
  });

  it("mouse mobile matches max-width only", () => {
    stubMatchMedia({ touch: false });
    expect(window.matchMedia("(max-width: 767px)").matches).toBe(true);
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(false);
    vi.unstubAllGlobals();
  });
});
