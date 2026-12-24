import { describe, expect, it } from "vitest";
import appSource from "./App.tsx?raw";
import { MOBILE_SELECTION_CLEARANCE } from "@/lib/responsive";

describe("app main scroll selection clearance", () => {
  it("marks the shell scroller used for selection-mode padding", () => {
    expect(appSource).toContain("data-app-main-scroll");
  });

  it("keeps the shared clearance token aligned with the bulk bar", () => {
    expect(MOBILE_SELECTION_CLEARANCE).toBe("calc(11rem + env(safe-area-inset-bottom))");
  });
});
