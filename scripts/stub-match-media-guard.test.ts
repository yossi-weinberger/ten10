import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listSourceFiles } from "./list-source-files";

/** Local matchMedia stubs copied across tests (#780, later SupportPayLink). */
const LOCAL_STUB_RE = /(?:export\s+)?function\s+(stubMatchMedia|stubDesktop)\s*\(/;

/** Shared helper + its unit test may define the canonical stub. */
const STUB_OWN_FILES = new Set([
  "src/test/stub-match-media.ts",
  "src/test/stub-match-media.test.ts",
]);

function findLocalMatchMediaStubs(source: string): string[] {
  return [...source.matchAll(new RegExp(LOCAL_STUB_RE.source, "g"))].map(
    (match) => match[1],
  );
}

function findTestsWithLocalMatchMediaStubs(): string[] {
  const problems: string[] = [];
  for (const path of listSourceFiles("src", { includeTests: true })) {
    if (!path.includes(".test.")) continue;
    if (STUB_OWN_FILES.has(path)) continue;
    const locals = findLocalMatchMediaStubs(readFileSync(path, "utf8"));
    if (locals.length === 0) continue;
    problems.push(
      `${path} defines local ${locals.join(", ")}(); import stubMatchMedia ` +
        `from src/test/stub-match-media.ts instead (#780).`,
    );
  }
  return problems;
}

function findProductionImportsOfTestStub(): string[] {
  const problems: string[] = [];
  for (const path of listSourceFiles("src", { includeTests: false })) {
    if (path.startsWith("src/test/")) continue;
    const source = readFileSync(path, "utf8");
    if (
      /from\s+["']@\/test\/stub-match-media["']/.test(source) ||
      /from\s+["'][^"']*stub-match-media["']/.test(source)
    ) {
      problems.push(
        `${path} imports the test-only stubMatchMedia helper; keep it out of production.`,
      );
    }
  }
  return problems;
}

describe("tests share stubMatchMedia from src/test", () => {
  it("no test file defines a local stubMatchMedia / stubDesktop", () => {
    const problems = findTestsWithLocalMatchMediaStubs();
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("production source does not import the test-only stub helper", () => {
    const problems = findProductionImportsOfTestStub();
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
    expect(findLocalMatchMediaStubs(pastMistake).sort()).toEqual([
      "stubDesktop",
      "stubMatchMedia",
    ]);
  });

  it("fails on the SupportPayLink local stubMatchMedia that bypassed the GuideHelp-only guard", () => {
    // Historical shape from SupportPayLink.test.tsx on main after #802.
    const pastMistake = `
function stubMatchMedia(touch: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      const matches =
        touch && (query.includes("hover: none") || query.includes("pointer: coarse"));
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as unknown as MediaQueryList;
    }),
  );
}
`;
    expect(findLocalMatchMediaStubs(pastMistake)).toEqual(["stubMatchMedia"]);
  });
});
