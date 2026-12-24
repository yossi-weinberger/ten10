// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MOBILE_SELECTION_CLEARANCE } from "@/lib/responsive";

describe("app main scroll selection clearance", () => {
  it("marks the shell scroller and pads it from CSS while selection is active", () => {
    const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const cssSource = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

    expect(appSource).toContain("data-app-main-scroll");
    expect(cssSource).toContain('body[data-mobile-selection-active="true"] [data-app-main-scroll]');
    expect(cssSource).toContain(MOBILE_SELECTION_CLEARANCE);
    expect(cssSource).toContain("(max-width: 767px)");
    expect(cssSource).toContain("(pointer: coarse) and (max-height: 500px)");
  });
});
