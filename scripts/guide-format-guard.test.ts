import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listSourceFiles } from "./list-source-files";

/** Local money/number wrappers copied across guide sims (#769). */
const LOCAL_GUIDE_FORMAT_RE =
  /const\s+(money|number)\s*=\s*\([^)]*\)\s*=>\s*(?:\n\s*)?(?:formatCurrency|new\s+Intl\.NumberFormat)/;

function findLocalGuideFormatters(source: string): string[] {
  return [...source.matchAll(new RegExp(LOCAL_GUIDE_FORMAT_RE.source, "g"))].map(
    (match) => match[1],
  );
}

describe("guide sims share formatGuideMoney / formatGuideNumber", () => {
  it("guide modules do not redefine local money/number wrappers", () => {
    const problems: string[] = [];
    for (const path of listSourceFiles("src/components/guides")) {
      if (path.endsWith("/guide-format.ts")) continue;
      const locals = findLocalGuideFormatters(readFileSync(path, "utf8"));
      if (locals.length === 0) continue;
      problems.push(
        `${path} defines local ${locals.join(", ")}(); import ` +
          `formatGuideMoney / formatGuideNumber from ` +
          `src/components/guides/guide-format.ts instead (#769).`,
      );
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("fails on the duplicated money/number wrappers from #769", () => {
    // Historical shape from MaaserChomeshGuide and TransactionTypesGuide
    // before formatGuideMoney / formatGuideNumber were extracted.
    const pastMistake = `
  const money = (value: number) => formatCurrency(value, "ILS", i18n.language);
  const number = (value: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(
      value,
    );
`;
    expect(findLocalGuideFormatters(pastMistake).sort()).toEqual([
      "money",
      "number",
    ]);
  });
});
