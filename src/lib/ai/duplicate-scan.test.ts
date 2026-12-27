import { describe, expect, it } from "vitest";
import type { DuplicatePair, SavedTransactionRow } from "./duplicate-scan";

const REQUIRED_ROW_KEYS = [
  "id",
  "date",
  "amount",
  "currency",
  "type",
  "description",
] as const satisfies ReadonlyArray<keyof SavedTransactionRow>;

function savedRow(overrides: Partial<SavedTransactionRow> = {}): SavedTransactionRow {
  return {
    id: "tx-left",
    date: "2026-10-19",
    amount: 15,
    currency: "ILS",
    type: "donation",
    description: "bakery",
    ...overrides,
  };
}

function duplicatePair(
  left: Partial<SavedTransactionRow> = {},
  right: Partial<SavedTransactionRow> = {},
): DuplicatePair {
  return {
    left: savedRow({ id: "tx-left", ...left }),
    right: savedRow({ id: "tx-right", date: "2026-10-18", amount: 12.5, ...right }),
  };
}

describe("duplicate-scan types", () => {
  it("requires the saved-transaction fields the UI and scan loader read", () => {
    const row = savedRow();
    expect(Object.keys(row).sort()).toEqual([...REQUIRED_ROW_KEYS].sort());
    expect(typeof row.id).toBe("string");
    expect(typeof row.date).toBe("string");
    expect(typeof row.amount).toBe("number");
    expect(Number.isFinite(row.amount)).toBe(true);
    expect(typeof row.currency).toBe("string");
    expect(typeof row.type).toBe("string");
    expect(typeof row.description).toBe("string");
  });

  it("builds a pair with independent left and right sides", () => {
    const pair = duplicatePair(
      { description: "left side", amount: 40 },
      { description: "right side", amount: 40, currency: "USD", type: "expense" },
    );

    expect(pair.left.id).not.toBe(pair.right.id);
    expect(pair.left).toMatchObject({
      description: "left side",
      amount: 40,
      currency: "ILS",
      type: "donation",
    });
    expect(pair.right).toMatchObject({
      description: "right side",
      amount: 40,
      currency: "USD",
      type: "expense",
    });
  });

  it("keeps zero and fractional amounts as finite numbers", () => {
    expect(savedRow({ amount: 0 }).amount).toBe(0);
    expect(savedRow({ amount: 12.5 }).amount).toBe(12.5);
    expect(savedRow({ amount: -3 }).amount).toBe(-3);
  });

  it("allows empty currency, type, and description strings from the loader", () => {
    const row = savedRow({ currency: "", type: "", description: "" });
    expect(row).toEqual({
      id: "tx-left",
      date: "2026-10-19",
      amount: 15,
      currency: "",
      type: "",
      description: "",
    });
  });
});
