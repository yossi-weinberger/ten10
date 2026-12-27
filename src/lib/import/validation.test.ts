import { describe, expect, it } from "vitest";
import type { RecurringTransaction, Transaction } from "@/types/transaction";
import type {
  ImportNormalizedRow,
  ImportPreviewRow,
  ImportRowIssue,
} from "./import-session.types";
import {
  computeRowStatus,
  defaultApprovalForStatus,
  revalidateAfterEdit,
  validateDonationRules,
} from "./validation";

function normalized(
  overrides: Partial<ImportNormalizedRow> = {},
): ImportNormalizedRow {
  return {
    date: "2026-03-15",
    amount: 100,
    currency: "ILS",
    type: "expense",
    description: "Coffee",
    category: "food",
    recipient: null,
    payment_method: null,
    is_chomesh: false,
    original_amount: null,
    original_currency: null,
    conversion_rate: null,
    conversion_date: null,
    rate_source: null,
    source_recurring_id: null,
    occurrence_number: null,
    ...overrides,
  };
}

function previewRow(
  overrides: Partial<ImportPreviewRow> = {},
): ImportPreviewRow {
  return {
    id: "row-1",
    rowNumber: 1,
    raw: {},
    mapped: { amount: -100 },
    normalized: normalized(),
    status: "ready",
    issues: [],
    approved: true,
    ...overrides,
  };
}

function existingTx(
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    id: "tx-1",
    user_id: "user-1",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    date: "2026-03-15",
    amount: 100,
    currency: "ILS",
    description: "Coffee",
    type: "expense",
    category: "food",
    is_chomesh: false,
    recipient: null,
    payment_method: null,
    ...overrides,
  };
}

function recurring(
  overrides: Partial<RecurringTransaction> = {},
): RecurringTransaction {
  return {
    id: "rec-1",
    status: "active",
    start_date: "2026-01-01",
    next_due_date: "2026-03-15",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    day_of_month: 15,
    execution_count: 0,
    description: "Coffee",
    amount: 100,
    currency: "ILS",
    type: "expense",
    ...overrides,
  };
}

describe("computeRowStatus", () => {
  it("returns invalid when normalized data is missing", () => {
    expect(computeRowStatus({ issues: [] })).toBe("invalid");
    expect(
      computeRowStatus({
        normalized: undefined,
        issues: [{ code: "possible_duplicate" }],
      }),
    ).toBe("invalid");
  });

  it("returns invalid for any fatal issue code", () => {
    const fatalCodes: ImportRowIssue["code"][] = [
      "missing_required_field",
      "invalid_date",
      "date_before_minimum",
      "invalid_amount",
      "zero_amount",
      "unsupported_currency",
      "foreign_currency_not_supported",
      "donation_recipient_required",
    ];

    for (const code of fatalCodes) {
      expect(
        computeRowStatus({
          normalized: normalized(),
          issues: [{ code }],
        }),
      ).toBe("invalid");
    }
  });

  it("returns needs_review for warning issue codes", () => {
    const warningCodes: ImportRowIssue["code"][] = [
      "ambiguous_debit_credit",
      "possible_duplicate",
      "possible_recurring",
      "card_refund",
      "formula_cell",
      "invalid_type",
      "income_keyword_match",
    ];

    for (const code of warningCodes) {
      expect(
        computeRowStatus({
          normalized: normalized(),
          issues: [{ code }],
        }),
      ).toBe("needs_review");
    }
  });

  it("prefers invalid over needs_review when both fatal and warning issues exist", () => {
    expect(
      computeRowStatus({
        normalized: normalized(),
        issues: [
          { code: "possible_duplicate" },
          { code: "invalid_amount" },
        ],
      }),
    ).toBe("invalid");
  });

  it("returns ready when there are no issues", () => {
    expect(
      computeRowStatus({ normalized: normalized(), issues: [] }),
    ).toBe("ready");
  });
});

describe("defaultApprovalForStatus", () => {
  it("selects only ready rows by default", () => {
    expect(defaultApprovalForStatus("ready")).toBe(true);
    expect(defaultApprovalForStatus("needs_review")).toBe(false);
    expect(defaultApprovalForStatus("invalid")).toBe(false);
  });
});

describe("validateDonationRules", () => {
  it("is a no-op and does not push donation_recipient_required", () => {
    const issues: ImportRowIssue[] = [];
    validateDonationRules(
      normalized({ type: "donation", recipient: null }),
      issues,
    );
    expect(issues).toEqual([]);
  });
});

describe("revalidateAfterEdit", () => {
  it("keeps existing issues and invalid status when normalized is missing", () => {
    const row = previewRow({
      normalized: undefined,
      issues: [{ code: "missing_required_field", field: "date" }],
      status: "invalid",
    });

    expect(revalidateAfterEdit(row)).toEqual({
      issues: [{ code: "missing_required_field", field: "date" }],
      status: "invalid",
    });
  });

  it("rebuilds issues from scratch and drops stale warnings without context", () => {
    const row = previewRow({
      issues: [
        { code: "possible_duplicate" },
        { code: "possible_recurring" },
        { code: "formula_cell" },
      ],
      status: "needs_review",
    });

    expect(revalidateAfterEdit(row)).toEqual({
      issues: [],
      status: "ready",
    });
  });

  it("keeps card_refund when type is still unset", () => {
    const row = previewRow({
      normalized: normalized({ type: null, description: "Refund" }),
      issues: [{ code: "card_refund" }, { code: "possible_duplicate" }],
      status: "needs_review",
    });

    expect(revalidateAfterEdit(row)).toEqual({
      issues: [{ code: "card_refund" }],
      status: "needs_review",
    });
  });

  it("drops card_refund once an explicit type is set", () => {
    const row = previewRow({
      normalized: normalized({ type: "income", description: "Refund" }),
      issues: [{ code: "card_refund" }],
      status: "needs_review",
    });

    expect(revalidateAfterEdit(row)).toEqual({
      issues: [],
      status: "ready",
    });
  });

  it("re-runs duplicate detection when context is provided", () => {
    const row = previewRow({
      normalized: normalized({
        date: "2026-03-15",
        amount: 100,
        currency: "ILS",
        type: "expense",
        description: "Coffee",
        category: "food",
      }),
      issues: [],
    });

    const result = revalidateAfterEdit(row, {
      existingTransactions: [existingTx()],
      recurringTransactions: [],
    });

    expect(result.issues).toEqual([{ code: "possible_duplicate" }]);
    expect(result.status).toBe("needs_review");
  });

  it("re-runs recurring detection when context is provided", () => {
    const row = previewRow({
      normalized: normalized({
        date: "2026-03-15",
        amount: 100,
        currency: "ILS",
        type: "expense",
        description: "Coffee",
      }),
      issues: [],
    });

    const result = revalidateAfterEdit(row, {
      existingTransactions: [],
      recurringTransactions: [recurring()],
    });

    expect(result.issues).toEqual([{ code: "possible_recurring" }]);
    expect(result.status).toBe("needs_review");
  });

  it("can surface both duplicate and recurring warnings together", () => {
    const row = previewRow({
      normalized: normalized({
        date: "2026-03-15",
        amount: 100,
        currency: "ILS",
        type: "expense",
        description: "Coffee",
        category: "food",
      }),
    });

    const result = revalidateAfterEdit(row, {
      existingTransactions: [existingTx()],
      recurringTransactions: [recurring()],
    });

    expect(result.issues.map((issue) => issue.code)).toEqual([
      "possible_duplicate",
      "possible_recurring",
    ]);
    expect(result.status).toBe("needs_review");
  });

  it("keeps card_refund alongside freshly detected duplicate warnings", () => {
    const row = previewRow({
      normalized: normalized({
        type: null,
        description: "Coffee",
        category: "food",
      }),
      issues: [{ code: "card_refund" }],
    });

    const result = revalidateAfterEdit(row, {
      existingTransactions: [
        existingTx({ type: "expense", description: "Coffee", category: "food" }),
      ],
      recurringTransactions: [],
    });

    // Duplicate fingerprint includes type; null vs expense means no match.
    expect(result.issues).toEqual([{ code: "card_refund" }]);
    expect(result.status).toBe("needs_review");
  });

  it("does not flag duplicates when fingerprints differ", () => {
    const row = previewRow({
      normalized: normalized({ description: "Different" }),
    });

    const result = revalidateAfterEdit(row, {
      existingTransactions: [existingTx()],
      recurringTransactions: [],
    });

    expect(result).toEqual({ issues: [], status: "ready" });
  });
});
