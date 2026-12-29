import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listSourceFiles } from "./list-source-files";

/**
 * Named local stubs (#780 GuideHelpSheet; later SupportPayLink).
 * Includes `const stubMatchMedia =` / `const stubDesktop =` arrow forms.
 */
const NAMED_STUB_RE =
  /(?:export\s+)?(?:function\s+(stubMatchMedia|stubDesktop)\s*\(|const\s+(stubMatchMedia|stubDesktop)\s*=)/;

/**
 * Generic inline jsdom stub from HomeFeedbackCard (#824) and many copies:
 * `Object.defineProperty(window, "matchMedia", ...)`.
 */
const DEFINE_PROPERTY_STUB_RE =
  /Object\.defineProperty\(\s*window\s*,\s*['"]matchMedia['"]/;

/** Shared helper + its unit test may define the canonical stub. */
const STUB_OWN_FILES = new Set([
  "src/test/stub-match-media.ts",
  "src/test/stub-match-media.test.ts",
]);

/**
 * Explicit exemptions. Prefer migrating to `stubMatchMedia` from
 * `src/test/stub-match-media.ts`. Every entry needs a reason.
 */
const MATCH_MEDIA_STUB_EXEMPTIONS: ReadonlyMap<string, string> = new Map([
  [
    "src/components/support/SupportPayLink.test.tsx",
    "SUMIT payment-link coverage is off-limits; local stubMatchMedia matches only hover:none / pointer:coarse (shared touch mode also matches max-width:767px).",
  ],
  [
    "src/hooks/useMobileCardLayout.test.tsx",
    "Query-specific MediaQueryList with listener buckets for MOBILE_CARD_QUERY — not the shared always-false / touch helpers.",
  ],
  [
    "src/components/TransactionsTable/RecurringTransactionsTableDisplay.test.tsx",
    "Query-specific MediaQueryList with listener buckets for MOBILE_CARD_QUERY / COARSE_POINTER_QUERY — not the shared helpers.",
  ],
]);

export type LocalMatchMediaHit =
  | "stubMatchMedia"
  | "stubDesktop"
  | "defineProperty";

export function findLocalMatchMediaStubs(source: string): LocalMatchMediaHit[] {
  const hits = new Set<LocalMatchMediaHit>();
  for (const match of source.matchAll(new RegExp(NAMED_STUB_RE.source, "g"))) {
    hits.add((match[1] ?? match[2]) as "stubMatchMedia" | "stubDesktop");
  }
  if (DEFINE_PROPERTY_STUB_RE.test(source)) {
    hits.add("defineProperty");
  }
  return [...hits];
}

function findTestsWithLocalMatchMediaStubs(): string[] {
  const problems: string[] = [];
  for (const path of listSourceFiles("src", { includeTests: true })) {
    if (!path.includes(".test.")) continue;
    if (STUB_OWN_FILES.has(path)) continue;
    if (MATCH_MEDIA_STUB_EXEMPTIONS.has(path)) continue;
    const locals = findLocalMatchMediaStubs(readFileSync(path, "utf8"));
    if (locals.length === 0) continue;
    problems.push(
      `${path} defines local matchMedia stub (${locals.join(", ")}); import stubMatchMedia ` +
        `from src/test/stub-match-media.ts instead (#780/#824), or add an explicit exemption.`,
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

function findStaleExemptions(): string[] {
  const problems: string[] = [];
  for (const [path, reason] of MATCH_MEDIA_STUB_EXEMPTIONS) {
    let source: string;
    try {
      source = readFileSync(path, "utf8");
    } catch {
      problems.push(`${path} is exempt (${reason}) but the file is missing.`);
      continue;
    }
    if (findLocalMatchMediaStubs(source).length === 0) {
      problems.push(
        `${path} is exempt but no longer defines a local matchMedia stub; remove the exemption.`,
      );
    }
  }
  return problems;
}

describe("tests share stubMatchMedia from src/test", () => {
  it("no test file defines a local stubMatchMedia / stubDesktop / Object.defineProperty matchMedia", () => {
    const problems = findTestsWithLocalMatchMediaStubs();
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("exemptions stay justified (still present, still stubbing)", () => {
    const problems = findStaleExemptions();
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

  it("fails on const-arrow stubMatchMedia / stubDesktop forms", () => {
    const pastMistake = `
const stubMatchMedia = (touch: boolean) => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: touch })));
};
const stubDesktop = () => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
};
`;
    expect(findLocalMatchMediaStubs(pastMistake).sort()).toEqual([
      "stubDesktop",
      "stubMatchMedia",
    ]);
  });

  it("fails on the real pre-fix HomeFeedbackCard Object.defineProperty stub from #824", () => {
    // Exact block from origin/main HomeFeedbackCard.test.tsx before this pass.
    const pastMistake = `
describe("HomeFeedbackCard sidebar trigger contrast", () => {
  beforeEach(() => {
    cleanup();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });
});
`;
    expect(findLocalMatchMediaStubs(pastMistake)).toEqual(["defineProperty"]);
  });
});
