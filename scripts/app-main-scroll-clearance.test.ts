import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("app main scroll selection clearance CSS", () => {
  it("pads the shell scroller while body selection mode is active", () => {
    const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const cssSource = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

    expect(appSource).toContain("data-app-main-scroll");
    expect(cssSource).toContain('body[data-mobile-selection-active="true"] [data-app-main-scroll]');
    expect(cssSource).toContain("calc(11rem + env(safe-area-inset-bottom))");
    expect(cssSource).toContain("(max-width: 767px)");
    expect(cssSource).toContain("(pointer: coarse) and (max-height: 500px)");
  });
});
