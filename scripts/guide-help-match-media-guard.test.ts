import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listSourceFiles } from "./list-source-files";

/** Local matchMedia stubs copied across GuideHelpSheet tests (#780). */
const LOCAL_STUB_RE = /function\s+(stubMatchMedia|stubDesktop)\s*\(/;

function findLocalGuideHelpMatchMediaStubs(source: string): string[] {
  return [...source.matchAll(new RegExp(LOCAL_STUB_RE.source, "g"))].map(
    (match) => match[1],
  );
}

describe("GuideHelpSheet tests share stubMatchMedia", () => {
  it("GuideHelpSheet tests import the shared stub (no local stubMatchMedia)", () => {
    const problems: string[] = [];
    for (const path of listSourceFiles("src/components/guides", {
      includeTests: true,
    })) {
      if (!/GuideHelpSheet\.[^/]+\.test\.(ts|tsx)$/.test(path)) continue;
      const locals = findLocalGuideHelpMatchMediaStubs(readFileSync(path, "utf8"));
      if (locals.length === 0) continue;
      problems.push(
        `${path} defines local ${locals.join(", ")}(); import stubMatchMedia ` +
          `from src/components/guides/guide-help-match-media.ts instead (#780).`,
      );
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("fails on the duplicated stubMatchMedia from #780", () => {
    // Historical shape from GuideHelpSheet.fallback.test.tsx and
    // GuideHelpSheet.focus.test.tsx before the shared helper.
    const pastMistake = `
function stubMatchMedia(touch: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches:
        query.includes("max-width: 767px") ||
        (touch && (query.includes("pointer: coarse") || query.includes("hover: none"))),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function stubDesktop() {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({
    matches: !query.includes("max-width: 767px"),
  })));
}
`;
    expect(findLocalGuideHelpMatchMediaStubs(pastMistake).sort()).toEqual([
      "stubDesktop",
      "stubMatchMedia",
    ]);
  });
});
