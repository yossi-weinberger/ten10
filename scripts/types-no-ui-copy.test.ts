import { describe, expect, it } from "vitest";
import {
  auditTypesDirectory,
  findTypesUiCopyIssues,
} from "./types-no-ui-copy";

describe("src/types must not hold UI copy", () => {
  it("keeps src/types free of Hebrew copy and *Labels string maps", () => {
    const issues = auditTypesDirectory("src/types");
    expect(issues, issues.map((issue) => issue.message).join("\n")).toEqual([]);
  });

  it("fails on the pre-3516dc7f recurringStatusLabels trap", () => {
    // Historical shape from e1598b5c^ / #722 before status labels moved to i18n.
    const source = `export const recurringStatusLabels: Record<string, string> = {
  active: "פעיל",
  paused: "מושהה",
  completed: "הושלם",
  cancelled: "בוטל",
};

export const recurringFrequencyLabels: Record<string, string> = {
  monthly: "חודשי",
  weekly: "שבועי",
  yearly: "שנתי",
  daily: "יומי",
};
`;

    const issues = findTypesUiCopyIssues(
      source,
      "src/types/recurringTransactionLabels.ts",
    );

    expect(issues.map((issue) => `${issue.kind}:${issue.detail}`).sort()).toEqual([
      "hebrew_in_types:line 2",
      "labels_export:recurringFrequencyLabels",
      "labels_export:recurringStatusLabels",
    ]);
  });
});
