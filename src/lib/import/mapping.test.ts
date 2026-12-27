import { describe, expect, it } from "vitest";
import type { ColumnMapping, ParsedFile } from "./import-session.types";
import {
  TARGET_FIELD_REQUIRED,
  analyzeParsedFile,
  applyMappings,
  detectTen10Template,
  suggestMappings,
  validateMappings,
} from "./mapping";

function mapping(
  sourceColumn: string,
  targetField: ColumnMapping["targetField"],
): ColumnMapping {
  return { sourceColumn, targetField };
}

function targetOf(headers: string[], sourceColumn: string) {
  return suggestMappings(headers).find(
    (entry) => entry.sourceColumn === sourceColumn,
  )?.targetField;
}

function makeParsedFile(
  overrides: Partial<ParsedFile> & Pick<ParsedFile, "headers">,
): ParsedFile {
  return {
    rows: [],
    sampleRows: [],
    rowCount: 0,
    ...overrides,
  };
}

describe("TARGET_FIELD_REQUIRED", () => {
  it("marks date and amount as required and leaves the rest optional", () => {
    expect(TARGET_FIELD_REQUIRED.date).toBe(true);
    expect(TARGET_FIELD_REQUIRED.amount).toBe(true);
    expect(TARGET_FIELD_REQUIRED.debit).toBe(false);
    expect(TARGET_FIELD_REQUIRED.credit).toBe(false);
    expect(TARGET_FIELD_REQUIRED.description).toBe(false);
    expect(TARGET_FIELD_REQUIRED.currency).toBe(false);
    expect(TARGET_FIELD_REQUIRED.type).toBe(false);
    expect(TARGET_FIELD_REQUIRED.category).toBe(false);
    expect(TARGET_FIELD_REQUIRED.recipient).toBe(false);
    expect(TARGET_FIELD_REQUIRED.payment_method).toBe(false);
    expect(TARGET_FIELD_REQUIRED.is_chomesh).toBe(false);
  });
});

describe("detectTen10Template", () => {
  it("returns true when English template date and amount headers are present", () => {
    expect(detectTen10Template(["Date", "Amount", "Description"])).toBe(true);
  });

  it("returns true when Hebrew template date and amount headers are present", () => {
    expect(detectTen10Template(["תאריך", "סכום", "תיאור"])).toBe(true);
  });

  it("returns false when required template pair is incomplete", () => {
    expect(detectTen10Template(["Date", "Description"])).toBe(false);
    expect(detectTen10Template(["Amount"])).toBe(false);
    expect(detectTen10Template([])).toBe(false);
  });

  it("is case-insensitive after header normalization", () => {
    expect(detectTen10Template(["  DATE  ", "amount"])).toBe(true);
  });
});

describe("suggestMappings", () => {
  it("maps common English headers to target fields", () => {
    const mappings = suggestMappings([
      "date",
      "amount",
      "description",
      "currency",
      "type",
      "category",
      "recipient",
      "payment_method",
    ]);

    expect(mappings).toEqual([
      mapping("date", "date"),
      mapping("amount", "amount"),
      mapping("description", "description"),
      mapping("currency", "currency"),
      mapping("type", "type"),
      mapping("category", "category"),
      mapping("recipient", "recipient"),
      mapping("payment_method", "payment_method"),
    ]);
  });

  it("returns null for unknown headers and ignored bank metadata", () => {
    const mappings = suggestMappings([
      "תאריך עסקה",
      "סכום חיוב",
      "Unknown Column",
      "יתרה",
      "אסמכתא",
      "שער המרה",
      "תאריך עברי",
    ]);

    expect(targetOf(["תאריך עסקה", "סכום חיוב", "Unknown Column"], "Unknown Column")).toBeNull();
    expect(mappings.find((entry) => entry.sourceColumn === "יתרה")?.targetField).toBeNull();
    expect(mappings.find((entry) => entry.sourceColumn === "אסמכתא")?.targetField).toBeNull();
    expect(mappings.find((entry) => entry.sourceColumn === "שער המרה")?.targetField).toBeNull();
    expect(mappings.find((entry) => entry.sourceColumn === "תאריך עברי")?.targetField).toBeNull();
  });

  it("uses Ten10 template header map when the file looks like a Ten10 template", () => {
    const headers = [
      "date",
      "amount",
      "description",
      "currency",
      "type",
      "category",
      "recipient",
      "payment_method",
      "is_chomesh",
    ];
    const mappings = suggestMappings(headers);

    expect(detectTen10Template(headers)).toBe(true);
    expect(mappings.every((entry) => entry.targetField !== null)).toBe(true);
    expect(mappings.find((entry) => entry.sourceColumn === "is_chomesh")?.targetField).toBe(
      "is_chomesh",
    );
  });

  it("prefers transaction date over secondary value/charge dates", () => {
    // Avoid exact Ten10 he pair (תאריך+סכום) so conflict resolution runs.
    const mappings = suggestMappings([
      "תאריך ערך",
      "תאריך",
      "בחובה",
      "בזכות",
    ]);

    expect(mappings.find((entry) => entry.sourceColumn === "תאריך")?.targetField).toBe(
      "date",
    );
    expect(mappings.find((entry) => entry.sourceColumn === "תאריך ערך")?.targetField).toBeNull();
  });

  it("prefers charge amount over original transaction amount", () => {
    const mappings = suggestMappings([
      "תאריך עסקה",
      "סכום עסקה",
      "סכום חיוב",
    ]);

    expect(mappings.find((entry) => entry.sourceColumn === "סכום חיוב")?.targetField).toBe(
      "debit",
    );
    expect(mappings.find((entry) => entry.sourceColumn === "סכום עסקה")?.targetField).toBeNull();
  });

  it("keeps bank debit+credit columns and clears a competing amount column", () => {
    // Non-template date header so resolveMappingConflicts runs.
    const mappings = suggestMappings([
      "תאריך עסקה",
      "Amount",
      "Debit",
      "Credit",
    ]);

    expect(mappings.find((entry) => entry.sourceColumn === "Amount")?.targetField).toBeNull();
    expect(mappings.find((entry) => entry.sourceColumn === "Debit")?.targetField).toBe(
      "debit",
    );
    expect(mappings.find((entry) => entry.sourceColumn === "Credit")?.targetField).toBe(
      "credit",
    );
    expect(validateMappings(mappings).valid).toBe(true);
  });

  it("clears credit when amount is present without debit", () => {
    const mappings = suggestMappings(["תאריך עסקה", "Amount", "Credit"]);

    expect(mappings.find((entry) => entry.sourceColumn === "Amount")?.targetField).toBe(
      "amount",
    );
    expect(mappings.find((entry) => entry.sourceColumn === "Credit")?.targetField).toBeNull();
    expect(validateMappings(mappings).valid).toBe(true);
  });

  it("keeps charge-amount debit and clears competing amount", () => {
    const mappings = suggestMappings([
      "תאריך עסקה",
      "סכום עסקה",
      "סכום חיוב",
    ]);

    expect(mappings.find((entry) => entry.sourceColumn === "סכום חיוב")?.targetField).toBe(
      "debit",
    );
    expect(mappings.find((entry) => entry.sourceColumn === "סכום עסקה")?.targetField).toBeNull();
  });

  it("maps currency-shaped headers only to currency", () => {
    const mappings = suggestMappings(["תאריך עסקה", "סכום חיוב", "מטבע חיוב"]);

    expect(mappings.find((entry) => entry.sourceColumn === "מטבע חיוב")?.targetField).toBe(
      "currency",
    );
    expect(mappings.find((entry) => entry.sourceColumn === "סכום חיוב")?.targetField).toBe(
      "debit",
    );
  });

  it("keeps the first duplicate for type/category-like optional fields", () => {
    const mappings = suggestMappings([
      "תאריך עסקה",
      "Amount",
      "Type",
      "Transaction Type",
    ]);

    const typeMapped = mappings.filter((entry) => entry.targetField === "type");
    expect(typeMapped).toHaveLength(1);
    expect(typeMapped[0]?.sourceColumn).toBe("Type");
  });

  it("returns an empty array for empty headers", () => {
    expect(suggestMappings([])).toEqual([]);
  });

  it("does not map short aliases via substring into compound headers", () => {
    // "סוג" is shorter than 4 chars, so "סוג תנועה" must not inherit type via substring.
    // Avoid exact Ten10 he pair by using a non-template amount header.
    const mappings = suggestMappings(["תאריך", "בחובה", "סוג תנועה"]);
    const typeTargets = mappings.filter((entry) => entry.targetField === "type");
    expect(typeTargets.map((entry) => entry.sourceColumn)).not.toContain("סוג תנועה");
  });

  it("maps payment method aliases outside the Ten10 template path", () => {
    const mappings = suggestMappings([
      "תאריך עסקה",
      "Amount",
      "Payment Method",
    ]);

    expect(
      mappings.find((entry) => entry.sourceColumn === "Payment Method")?.targetField,
    ).toBe("payment_method");
  });
});

describe("validateMappings", () => {
  it("accepts a minimal valid date+amount mapping", () => {
    expect(
      validateMappings([mapping("Date", "date"), mapping("Amount", "amount")]),
    ).toEqual({ valid: true, errors: [] });
  });

  it("accepts debit-only or credit-only money columns", () => {
    expect(
      validateMappings([mapping("Date", "date"), mapping("Debit", "debit")]).valid,
    ).toBe(true);
    expect(
      validateMappings([mapping("Date", "date"), mapping("Credit", "credit")])
        .valid,
    ).toBe(true);
  });

  it("reports dateMissing when date is absent", () => {
    expect(
      validateMappings([mapping("Amount", "amount")]),
    ).toEqual({ valid: false, errors: ["dateMissing"] });
  });

  it("reports amountMissing when no money columns are mapped", () => {
    expect(
      validateMappings([mapping("Date", "date"), mapping("Notes", "description")]),
    ).toEqual({ valid: false, errors: ["amountMissing"] });
  });

  it("reports amountAndDebitCredit when amount coexists with debit/credit", () => {
    expect(
      validateMappings([
        mapping("Date", "date"),
        mapping("Amount", "amount"),
        mapping("Debit", "debit"),
      ]).errors,
    ).toContain("amountAndDebitCredit");
  });

  it("reports duplicateTarget for non-description duplicates", () => {
    expect(
      validateMappings([
        mapping("Date", "date"),
        mapping("Value Date", "date"),
        mapping("Amount", "amount"),
      ]).errors,
    ).toContain("duplicateTarget");
  });

  it("allows multiple description targets without duplicateTarget", () => {
    const result = validateMappings([
      mapping("Date", "date"),
      mapping("Amount", "amount"),
      mapping("Merchant", "description"),
      mapping("Details", "description"),
    ]);

    expect(result.valid).toBe(true);
    expect(result.errors).not.toContain("duplicateTarget");
  });

  it("ignores null target fields when validating", () => {
    expect(
      validateMappings([
        mapping("Date", "date"),
        mapping("Amount", "amount"),
        mapping("Balance", null),
      ]),
    ).toEqual({ valid: true, errors: [] });
  });

  it("can accumulate multiple validation errors", () => {
    const result = validateMappings([
      mapping("Amount", "amount"),
      mapping("Debit", "debit"),
      mapping("Other Amount", "amount"),
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        "duplicateTarget",
        "amountAndDebitCredit",
        "dateMissing",
      ]),
    );
  });
});

describe("applyMappings", () => {
  const mappings: ColumnMapping[] = [
    mapping("Date", "date"),
    mapping("Amount", "amount"),
    mapping("Merchant", "description"),
    mapping("Details", "description"),
    mapping("Currency", "currency"),
    mapping("Ignored", null),
  ];

  it("maps present columns onto ImportMappedRow fields", () => {
    expect(
      applyMappings(
        {
          Date: "2024-01-15",
          Amount: -42.5,
          Merchant: "Cafe",
          Details: "Lunch",
          Currency: "ILS",
        },
        mappings,
      ),
    ).toEqual({
      date: "2024-01-15",
      amount: -42.5,
      description: "Cafe - Lunch",
      currency: "ILS",
    });
  });

  it("skips missing source columns and null targets", () => {
    expect(
      applyMappings({ Date: "2024-02-01", Amount: 10 }, mappings),
    ).toEqual({
      date: "2024-02-01",
      amount: 10,
    });
  });

  it("preserves formula metadata when the Excel formula flag is set", () => {
    expect(
      applyMappings(
        {
          Date: "2024-03-01",
          Amount: 12,
          __formula_Amount: true,
        },
        [mapping("Date", "date"), mapping("Amount", "amount")],
      ),
    ).toEqual({
      date: "2024-03-01",
      amount: { __formulaValue: 12, __isFormula: true },
    });
  });

  it("joins description parts and unwraps formula description values", () => {
    expect(
      applyMappings(
        {
          Date: "2024-04-01",
          Amount: 1,
          Merchant: "  Shop  ",
          Details: "  aisle 3  ",
          Empty: "   ",
          __formula_Details: true,
        },
        [
          mapping("Date", "date"),
          mapping("Amount", "amount"),
          mapping("Merchant", "description"),
          mapping("Details", "description"),
          mapping("Empty", "description"),
        ],
      ).description,
    ).toBe("Shop - aisle 3");
  });

  it("returns an empty description when all description parts are blank", () => {
    expect(
      applyMappings(
        { Date: "2024-05-01", Amount: 3, A: " ", B: null },
        [
          mapping("Date", "date"),
          mapping("Amount", "amount"),
          mapping("A", "description"),
          mapping("B", "description"),
        ],
      ),
    ).toEqual({
      date: "2024-05-01",
      amount: 3,
      description: "",
    });
  });

  it("returns an empty object when nothing maps", () => {
    expect(applyMappings({ Foo: 1 }, [mapping("Bar", "date")])).toEqual({});
    expect(applyMappings({}, [])).toEqual({});
  });
});

describe("analyzeParsedFile", () => {
  it("reports duplicate and empty headers", () => {
    const diagnostics = analyzeParsedFile(
      makeParsedFile({
        headers: ["Date", "date", "", "Amount"],
      }),
      [
        mapping("Date", "date"),
        mapping("date", null),
        mapping("", null),
        mapping("Amount", "amount"),
      ],
    );

    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "duplicate_headers",
          columns: ["Date"],
          count: 1,
        }),
        expect.objectContaining({ code: "empty_headers", count: 1 }),
      ]),
    );
  });

  it("reports multiple description candidates", () => {
    const diagnostics = analyzeParsedFile(
      makeParsedFile({ headers: ["Date", "Amount", "A", "B"] }),
      [
        mapping("Date", "date"),
        mapping("Amount", "amount"),
        mapping("A", "description"),
        mapping("B", "description"),
      ],
    );

    expect(diagnostics).toContainEqual({
      code: "multiple_description_candidates",
      columns: ["A", "B"],
      count: 2,
    });
  });

  it("reports amount with debit/credit coexistence", () => {
    const diagnostics = analyzeParsedFile(
      makeParsedFile({ headers: ["Date", "Amount", "Debit"] }),
      [
        mapping("Date", "date"),
        mapping("Amount", "amount"),
        mapping("Debit", "debit"),
      ],
    );

    expect(diagnostics).toContainEqual({ code: "amount_debit_credit_columns" });
  });

  it("reports many unmapped columns when half or more are unmapped", () => {
    const headers = ["Date", "Amount", "A", "B", "C", "D", "E", "F"];
    const mappings = [
      mapping("Date", "date"),
      mapping("Amount", "amount"),
      mapping("A", null),
      mapping("B", null),
      mapping("C", null),
      mapping("D", null),
      mapping("E", null),
      mapping("F", null),
    ];

    const diagnostics = analyzeParsedFile(makeParsedFile({ headers }), mappings);

    expect(diagnostics).toContainEqual({
      code: "many_unmapped_columns",
      count: 6,
    });
  });

  it("reports multi-sheet workbooks", () => {
    const diagnostics = analyzeParsedFile(
      makeParsedFile({
        headers: ["Date", "Amount"],
        availableSheets: ["Sheet1", "Sheet2"],
      }),
      [mapping("Date", "date"), mapping("Amount", "amount")],
    );

    expect(diagnostics).toContainEqual({
      code: "multi_sheet_workbook",
      columns: ["Sheet1", "Sheet2"],
      count: 2,
    });
  });

  it("uses suggestMappings when mappings are omitted", () => {
    const diagnostics = analyzeParsedFile(
      makeParsedFile({
        headers: ["Date", "Amount", "Description"],
      }),
    );

    expect(diagnostics).toEqual([]);
  });

  it("returns no diagnostics for a clean single-sheet mapping", () => {
    expect(
      analyzeParsedFile(
        makeParsedFile({
          headers: ["Date", "Amount"],
          availableSheets: ["Only"],
        }),
        [mapping("Date", "date"), mapping("Amount", "amount")],
      ),
    ).toEqual([]);
  });
});
