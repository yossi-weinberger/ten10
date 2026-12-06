import { describe, expect, it } from "vitest";
import {
  auditLocalePair,
  findPluralFormIssues,
  listLocaleJsonFiles,
  type LocaleTree,
} from "./hebrew-plural-forms";

const LOCALES_ROOT = "public/locales";

describe("Hebrew plural forms", () => {
  it("requires _two for every Hebrew plural family and matching en _one/_other", () => {
    const issues = listLocaleJsonFiles(`${LOCALES_ROOT}/he`).flatMap((fileName) =>
      auditLocalePair(LOCALES_ROOT, fileName),
    );

    expect(issues, issues.map((issue) => issue.message).join("\n")).toEqual([]);
  });

  it("fails on the pre-7207f7ee import result shape (missing Hebrew _two)", () => {
    // Historical shape from 7207f7ee^ before dual-plural fixes in the import wizard.
    const heTree: LocaleTree = {
      result: {
        inserted_one: "עסקה {{count}} יובאה בהצלחה",
        inserted_other: "{{count}} תנועות יובאו בהצלחה",
        failed_one: "שורה {{count}} נכשלה בייבוא",
        failed_other: "{{count}} שורות נכשלו בייבוא",
        skipped: "{{count}} שורות לא נבחרו",
      },
    };
    const enTree: LocaleTree = {
      result: {
        inserted_one: "1 transaction saved",
        inserted_other: "{{count}} transactions saved",
        failed_one: "1 row wasn't saved",
        failed_other: "{{count}} rows weren't saved",
        skipped: "{{count}} rows were not selected",
      },
    };

    const issues = findPluralFormIssues({
      heFile: "public/locales/he/import.json",
      enFile: "public/locales/en/import.json",
      heTree,
      enTree,
    });

    expect(issues.map((issue) => `${issue.kind}:${issue.base}`).sort()).toEqual([
      "missing_he_two:result.failed",
      "missing_he_two:result.inserted",
    ]);
  });

  it("fails when Hebrew pluralized skipped but English kept a bare key", () => {
    // Leftover after 7207f7ee pluralized he result.skipped and left en.result.skipped bare.
    const heTree: LocaleTree = {
      result: {
        skipped_one: "שורה אחת לא נבחרה",
        skipped_two: "שתי שורות לא נבחרו",
        skipped_many: "{{count}} שורות לא נבחרו",
        skipped_other: "{{count}} שורות לא נבחרו",
      },
    };
    const enTree: LocaleTree = {
      result: {
        skipped: "{{count}} rows were not selected",
      },
    };

    const issues = findPluralFormIssues({
      heFile: "public/locales/he/import.json",
      enFile: "public/locales/en/import.json",
      heTree,
      enTree,
    });

    expect(issues.map((issue) => `${issue.kind}:${issue.base}`).sort()).toEqual([
      "en_bare_key:result.skipped",
      "missing_en_one:result.skipped",
      "missing_en_other:result.skipped",
    ]);
  });
});
