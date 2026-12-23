import { describe, expect, it } from "vitest";
import {
  AI_DRAFT,
  FILE_IMPORT,
} from "../../../supabase/functions/_shared/transaction-domain/transaction-types.ts";
import { resolveType, resolveTypeWithIssues } from "./type-resolver";

describe("resolveTypeWithIssues (FILE_IMPORT default)", () => {
  it("resolves locale aliases for allowed import types", () => {
    expect(resolveTypeWithIssues({ amount: -10, rawType: "income" })).toEqual({
      type: "income",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: 10, rawType: "  Debit  " })).toEqual({
      type: "expense",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: 10, rawType: "צדקה" })).toEqual({
      type: "donation",
      issues: [],
    });
    expect(
      resolveTypeWithIssues({ amount: -10, rawType: "recognized expense" }),
    ).toEqual({ type: "recognized-expense", issues: [] });
  });

  it("falls through when rawType is empty, null, or whitespace-only", () => {
    expect(resolveTypeWithIssues({ amount: 5, rawType: null })).toEqual({
      type: "income",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: -5, rawType: "" })).toEqual({
      type: "expense",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: -5, rawType: "   " })).toEqual({
      type: "expense",
      issues: [],
    });
  });

  it("treats non-importable alias רגילה as a fall-through to sign inference", () => {
    expect(resolveTypeWithIssues({ amount: -5, rawType: "רגילה" })).toEqual({
      type: "expense",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: 5, rawType: "רגילה" })).toEqual({
      type: "income",
      issues: [],
    });
  });

  it("does not accept FILE_IMPORT-disallowed canonical keys as aliases", () => {
    expect(
      resolveTypeWithIssues({ amount: -5, rawType: "recognized-expense" }),
    ).toEqual({ type: "expense", issues: [] });
    expect(
      resolveTypeWithIssues({ amount: -5, rawType: "exempt-income" }),
    ).toEqual({ type: "expense", issues: [] });
    expect(
      resolveTypeWithIssues({ amount: 5, rawType: "non_tithe_donation" }),
    ).toEqual({ type: "income", issues: [] });
    expect(
      resolveTypeWithIssues({ amount: -5, rawType: "initial_balance" }),
    ).toEqual({ type: "expense", issues: [] });
  });

  it("infers income from negative amount when description keywords match", () => {
    expect(
      resolveTypeWithIssues({
        amount: -100,
        description: "Monthly salary deposit",
      }),
    ).toEqual({
      type: "income",
      issues: [{ code: "income_keyword_match" }],
    });
  });

  it("checks income keywords across category, recipient, paymentMethod, and rawType", () => {
    expect(
      resolveTypeWithIssues({ amount: -1, category: "עבודה" }),
    ).toMatchObject({ type: "income", issues: [{ code: "income_keyword_match" }] });
    expect(
      resolveTypeWithIssues({ amount: -1, recipient: "Bituach Leumi" }),
    ).toMatchObject({ type: "income", issues: [{ code: "income_keyword_match" }] });
    expect(
      resolveTypeWithIssues({ amount: -1, paymentMethod: "salary account" }),
    ).toMatchObject({ type: "income", issues: [{ code: "income_keyword_match" }] });
    expect(
      resolveTypeWithIssues({ amount: -1, rawType: "kollel stipend" }),
    ).toMatchObject({ type: "income", issues: [{ code: "income_keyword_match" }] });
  });

  it("ignores income keywords when amount is non-negative", () => {
    expect(
      resolveTypeWithIssues({ amount: 50, description: "salary" }),
    ).toEqual({ type: "income", issues: [] });
    expect(
      resolveTypeWithIssues({ amount: 0, description: "salary" }),
    ).toEqual({ type: "expense", issues: [] });
  });

  it("lets an explicit alias win over an income keyword", () => {
    expect(
      resolveTypeWithIssues({
        amount: -50,
        rawType: "expense",
        description: "salary",
      }),
    ).toEqual({ type: "expense", issues: [] });
  });

  it("falls back to amount sign when there is no usable type hint", () => {
    expect(resolveTypeWithIssues({ amount: 1 })).toEqual({
      type: "income",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: -1 })).toEqual({
      type: "expense",
      issues: [],
    });
    expect(resolveTypeWithIssues({ amount: 0 })).toEqual({
      type: "expense",
      issues: [],
    });
    expect(
      resolveTypeWithIssues({
        amount: 10,
        fromDebitCredit: true,
        debitValue: 99,
        creditValue: null,
      }),
    ).toEqual({ type: "income", issues: [] });
  });

  it("defaults to the FILE_IMPORT profile when none is passed", () => {
    expect(
      resolveTypeWithIssues({ amount: -5, rawType: "exempt-income" }),
    ).toEqual(
      resolveTypeWithIssues({ amount: -5, rawType: "exempt-income" }, FILE_IMPORT),
    );
  });
});

describe("resolveTypeWithIssues (AI_DRAFT profile)", () => {
  it("accepts allowed canonical type keys", () => {
    expect(
      resolveTypeWithIssues({ amount: -5, rawType: "exempt-income" }, AI_DRAFT),
    ).toEqual({ type: "exempt-income", issues: [] });
    expect(
      resolveTypeWithIssues(
        { amount: 5, rawType: "non_tithe_donation" },
        AI_DRAFT,
      ),
    ).toEqual({ type: "non_tithe_donation", issues: [] });
    expect(
      resolveTypeWithIssues(
        { amount: -5, rawType: "recognized-expense" },
        AI_DRAFT,
      ),
    ).toEqual({ type: "recognized-expense", issues: [] });
  });

  it("still rejects initial_balance and falls through to sign inference", () => {
    expect(
      resolveTypeWithIssues({ amount: 5, rawType: "initial_balance" }, AI_DRAFT),
    ).toEqual({ type: "income", issues: [] });
    expect(
      resolveTypeWithIssues(
        { amount: -5, rawType: "initial_balance" },
        AI_DRAFT,
      ),
    ).toEqual({ type: "expense", issues: [] });
  });

  it("still resolves locale aliases under AI_DRAFT", () => {
    expect(
      resolveTypeWithIssues({ amount: 1, rawType: "charity" }, AI_DRAFT),
    ).toEqual({ type: "donation", issues: [] });
  });
});

describe("resolveType", () => {
  it("returns only the inferred type from resolveTypeWithIssues", () => {
    expect(resolveType({ amount: -5, description: "salary" })).toBe("income");
    expect(resolveType({ amount: -5 })).toBe("expense");
    expect(resolveType({ amount: 5, rawType: "donation" })).toBe("donation");
    expect(resolveType({ amount: -5, rawType: "exempt-income" }, AI_DRAFT)).toBe(
      "exempt-income",
    );
  });
});
