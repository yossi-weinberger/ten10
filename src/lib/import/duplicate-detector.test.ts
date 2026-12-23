import { describe, expect, it } from "vitest";
import type { Transaction } from "@/types/transaction";
import type { ImportNormalizedRow } from "./import-session.types";
import {
  buildBatchFingerprintSet,
  buildExistingFingerprintSet,
  checkDuplicate,
} from "./duplicate-detector";

function normalized(
  overrides: Partial<ImportNormalizedRow> = {},
): ImportNormalizedRow {
  return {
    date: "2026-10-01",
    amount: 350,
    currency: "ILS",
    type: "expense",
    description: "Groceries",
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

function existing(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    user_id: "user-1",
    created_at: "2026-10-01T00:00:00.000Z",
    updated_at: "2026-10-01T00:00:00.000Z",
    date: "2026-10-01",
    amount: 350,
    currency: "ILS",
    type: "expense",
    description: "Groceries",
    category: "food",
    is_chomesh: false,
    recipient: null,
    payment_method: null,
    ...overrides,
  };
}

describe("buildExistingFingerprintSet", () => {
  it("returns an empty set for an empty transaction list", () => {
    expect(buildExistingFingerprintSet([])).toEqual(new Set());
  });

  it("indexes one fingerprint per distinct transaction shape", () => {
    const set = buildExistingFingerprintSet([
      existing(),
      existing({
        id: "tx-2",
        date: "2026-10-02",
        amount: 90,
        description: "Taxi",
        category: "transportation",
      }),
    ]);
    expect(set.size).toBe(2);
  });

  it("collapses identical fingerprints into a single set entry", () => {
    const set = buildExistingFingerprintSet([
      existing({ id: "a" }),
      existing({ id: "b" }),
    ]);
    expect(set.size).toBe(1);
  });
});

describe("checkDuplicate", () => {
  it("returns possible_duplicate when fingerprints match exactly", () => {
    const fingerprints = buildExistingFingerprintSet([existing()]);
    expect(checkDuplicate(normalized(), fingerprints)).toEqual({
      code: "possible_duplicate",
    });
  });

  it("returns null when no existing fingerprint matches", () => {
    const fingerprints = buildExistingFingerprintSet([existing()]);
    expect(
      checkDuplicate(normalized({ amount: 351 }), fingerprints),
    ).toBeNull();
  });

  it("returns null against an empty fingerprint set", () => {
    expect(checkDuplicate(normalized(), new Set())).toBeNull();
  });

  it("normalizes description case, trim, and 50-char truncation", () => {
    const long = "A".repeat(60);
    const fingerprints = buildExistingFingerprintSet([
      existing({ description: `  ${long.toLowerCase()}  ` }),
    ]);

    expect(
      checkDuplicate(
        normalized({ description: `  ${long.toUpperCase()}xx` }),
        fingerprints,
      ),
    ).toEqual({ code: "possible_duplicate" });
  });

  it("normalizes category case and surrounding whitespace", () => {
    const fingerprints = buildExistingFingerprintSet([
      existing({ category: "  Food  " }),
    ]);
    expect(
      checkDuplicate(normalized({ category: "FOOD" }), fingerprints),
    ).toEqual({ code: "possible_duplicate" });
  });

  it("treats null and empty descriptions as equivalent after trim", () => {
    const fingerprints = buildExistingFingerprintSet([
      existing({ description: null }),
    ]);
    expect(
      checkDuplicate(normalized({ description: "   " }), fingerprints),
    ).toEqual({ code: "possible_duplicate" });
  });

  it("does not match when date, currency, or type differ", () => {
    const fingerprints = buildExistingFingerprintSet([existing()]);

    expect(
      checkDuplicate(normalized({ date: "2026-10-02" }), fingerprints),
    ).toBeNull();
    expect(
      checkDuplicate(normalized({ currency: "USD" }), fingerprints),
    ).toBeNull();
    expect(
      checkDuplicate(normalized({ type: "income" }), fingerprints),
    ).toBeNull();
  });

  it("does not match when category differs after normalization", () => {
    const fingerprints = buildExistingFingerprintSet([existing()]);
    expect(
      checkDuplicate(normalized({ category: "housing" }), fingerprints),
    ).toBeNull();
  });

  it("does not match when description prefixes diverge before truncation", () => {
    const fingerprints = buildExistingFingerprintSet([
      existing({ description: "Groceries Market A" }),
    ]);
    expect(
      checkDuplicate(
        normalized({ description: "Groceries Market B" }),
        fingerprints,
      ),
    ).toBeNull();
  });
});

describe("buildBatchFingerprintSet", () => {
  it("flags the second identical row in the same batch", () => {
    const batch = buildBatchFingerprintSet();
    expect(batch.check(normalized())).toBeNull();
    expect(batch.check(normalized())).toEqual({ code: "possible_duplicate" });
    expect(batch.seen.size).toBe(1);
  });

  it("allows distinct rows and only flags later exact repeats", () => {
    const batch = buildBatchFingerprintSet();
    const taxi = normalized({
      date: "2026-10-04",
      amount: 90,
      description: "Taxi",
      category: "transportation",
    });

    expect(batch.check(normalized())).toBeNull();
    expect(batch.check(taxi)).toBeNull();
    expect(batch.check(taxi)).toEqual({ code: "possible_duplicate" });
    expect(batch.seen.size).toBe(2);
  });

  it("applies the same description/category normalization as existing checks", () => {
    const batch = buildBatchFingerprintSet();
    expect(
      batch.check(normalized({ description: "  groceries  ", category: "Food" })),
    ).toBeNull();
    expect(
      batch.check(normalized({ description: "GROCERIES", category: " food " })),
    ).toEqual({ code: "possible_duplicate" });
  });

  it("starts each batch builder with an empty seen set", () => {
    const first = buildBatchFingerprintSet();
    first.check(normalized());
    const second = buildBatchFingerprintSet();
    expect(second.seen.size).toBe(0);
    expect(second.check(normalized())).toBeNull();
  });
});
