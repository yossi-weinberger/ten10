import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction, Transaction } from "@/types/transaction";

const mockParseImportFile = vi.fn();

vi.mock("./importParse", () => ({
  parseImportFile: (...args: unknown[]) => mockParseImportFile(...args),
}));

import {
  TRANSACTION_DEDUPE_SELECT_FIELDS,
  WEB_IMPORT_BATCH_SIZE,
  buildTransactionImportFingerprint,
  filterDuplicateImportTransactions,
  getDesktopImportProgressTotal,
  getWebImportProgressTotal,
  isImportPayloadEmpty,
  tryParseImportFileContents,
  unpackImportTransactionItem,
} from "./importPrepare";

beforeEach(() => {
  vi.clearAllMocks();
});

function syntheticTransaction(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    date: "2024-06-01",
    amount: 25.5,
    currency: "ILS",
    type: "expense",
    category: "food",
    description: "Synthetic cafe",
    recipient: null,
    payment_method: "card",
    is_chomesh: false,
    ...overrides,
  };
}

describe("unpackImportTransactionItem", () => {
  it("unwraps nested TransactionForTable-like rows", () => {
    const nested = {
      transaction: syntheticTransaction({ id: "tx-1" }),
      recurring_info: { id: "rec-legacy", amount: 10 },
    };

    expect(unpackImportTransactionItem(nested)).toEqual({
      transaction: nested.transaction,
      recurringInfo: nested.recurring_info,
      oldRecurringId: "rec-legacy",
    });
  });

  it("treats a plain transaction object as the transaction itself", () => {
    const plain = syntheticTransaction({ source_recurring_id: "rec-from-tx" });

    expect(unpackImportTransactionItem(plain)).toEqual({
      transaction: plain,
      recurringInfo: undefined,
      oldRecurringId: "rec-from-tx",
    });
  });

  it("prefers source_recurring_id over recurring_info.id", () => {
    const item = {
      transaction: syntheticTransaction({ source_recurring_id: "from-tx" }),
      recurring_info: { id: "from-info" },
    };

    expect(unpackImportTransactionItem(item).oldRecurringId).toBe("from-tx");
  });

  it("ignores non-object recurring_info and non-string ids", () => {
    expect(
      unpackImportTransactionItem({
        transaction: syntheticTransaction(),
        recurring_info: "not-an-object",
      }),
    ).toMatchObject({
      recurringInfo: undefined,
      oldRecurringId: undefined,
    });

    expect(
      unpackImportTransactionItem({
        transaction: syntheticTransaction({ source_recurring_id: 123 }),
        recurring_info: { id: 456 },
      }).oldRecurringId,
    ).toBeUndefined();
  });

  it("falls back to the outer row when transaction is null or non-object", () => {
    const outer = {
      transaction: null,
      date: "2024-01-01",
      amount: 1,
      recurring_info: { id: "outer-rec" },
    };

    const unpacked = unpackImportTransactionItem(outer);
    expect(unpacked.transaction).toBe(outer);
    expect(unpacked.oldRecurringId).toBe("outer-rec");
  });
});

describe("tryParseImportFileContents", () => {
  it("returns ok with transactions and recurring on successful parse", () => {
    const transactions = [
      syntheticTransaction({ date: "2024-07-01", amount: 10 }),
    ] as unknown as Transaction[];
    const recurring = [
      { id: "r1", amount: 5 },
    ] as unknown as RecurringTransaction[];

    mockParseImportFile.mockReturnValue({ transactions, recurring });

    expect(tryParseImportFileContents('{"version":2,"transactions":[]}')).toEqual({
      ok: true,
      transactions,
      recurring,
    });
    expect(mockParseImportFile).toHaveBeenCalledWith(
      '{"version":2,"transactions":[]}',
    );
  });

  it("maps invalid_structure errors from parseImportFile", () => {
    mockParseImportFile.mockImplementation(() => {
      throw new Error("invalid_structure");
    });

    expect(tryParseImportFileContents("{}")).toEqual({
      ok: false,
      error: "invalid_structure",
    });
  });

  it("maps JSON and other thrown errors to invalid_json", () => {
    mockParseImportFile.mockImplementation(() => {
      throw new Error("invalid_json");
    });
    expect(tryParseImportFileContents("not-json")).toEqual({
      ok: false,
      error: "invalid_json",
    });

    mockParseImportFile.mockImplementation(() => {
      throw new TypeError("boom");
    });
    expect(tryParseImportFileContents("[]")).toEqual({
      ok: false,
      error: "invalid_json",
    });

    mockParseImportFile.mockImplementation(() => {
      throw "string-error";
    });
    expect(tryParseImportFileContents("[]")).toEqual({
      ok: false,
      error: "invalid_json",
    });
  });
});

describe("isImportPayloadEmpty", () => {
  it("is empty only when both collections are empty", () => {
    expect(isImportPayloadEmpty([], [])).toBe(true);
    expect(
      isImportPayloadEmpty(
        [syntheticTransaction()] as unknown as Transaction[],
        [],
      ),
    ).toBe(false);
    expect(
      isImportPayloadEmpty(
        [],
        [{ id: "r1" }] as unknown as RecurringTransaction[],
      ),
    ).toBe(false);
  });
});

describe("constants", () => {
  it("exposes the web batch size and dedupe select fields", () => {
    expect(WEB_IMPORT_BATCH_SIZE).toBe(100);
    expect(TRANSACTION_DEDUPE_SELECT_FIELDS).toEqual([
      "date",
      "amount",
      "currency",
      "type",
      "category",
      "description",
      "recipient",
      "payment_method",
      "is_chomesh",
      "original_amount",
      "original_currency",
      "conversion_rate",
      "conversion_date",
      "rate_source",
      "occurrence_number",
    ]);
  });
});

describe("buildTransactionImportFingerprint", () => {
  it("builds a stable fingerprint from snake_case fields", () => {
    const fingerprint = buildTransactionImportFingerprint(
      syntheticTransaction({
        description: "  Cafe  ",
        amount: 12,
        payment_method: "card",
      }),
    );

    expect(JSON.parse(fingerprint)).toEqual([
      "2024-06-01",
      12,
      "ILS",
      "expense",
      "food",
      "Cafe",
      null,
      "card",
      false,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("reads camelCase fallbacks when snake_case keys are absent", () => {
    const fingerprint = buildTransactionImportFingerprint({
      date: "2024-08-01",
      amount: 3,
      currency: "USD",
      type: "income",
      category: "salary",
      description: "Pay",
      recipient: "Acme",
      paymentMethod: "transfer",
      isChomesh: true,
      originalAmount: 3,
      originalCurrency: "USD",
      conversionRate: 1,
      conversionDate: "2024-08-01",
      rateSource: "manual",
      occurrenceNumber: 2,
    });

    expect(JSON.parse(fingerprint)).toEqual([
      "2024-08-01",
      3,
      "USD",
      "income",
      "salary",
      "Pay",
      "Acme",
      "transfer",
      true,
      3,
      "USD",
      1,
      "2024-08-01",
      "manual",
      2,
    ]);
  });

  it("normalizes blank strings and non-finite numbers to null", () => {
    const fingerprint = buildTransactionImportFingerprint(
      syntheticTransaction({
        description: "   ",
        amount: Number.NaN,
        currency: "",
        conversion_rate: Number.POSITIVE_INFINITY,
      }),
    );

    const values = JSON.parse(fingerprint) as unknown[];
    expect(values[1]).toBeNull(); // amount
    expect(values[2]).toBeNull(); // currency
    expect(values[5]).toBeNull(); // description
    expect(values[11]).toBeNull(); // conversion_rate
  });

  it("fingerprints nested table rows via unpackImportTransactionItem", () => {
    const nested = {
      transaction: syntheticTransaction({ description: "Nested" }),
      recurring_info: { id: "ignored-for-fingerprint" },
    };
    const plain = syntheticTransaction({ description: "Nested" });

    expect(buildTransactionImportFingerprint(nested)).toBe(
      buildTransactionImportFingerprint(plain),
    );
  });

  it("prefers the first known key when both snake and camel exist", () => {
    const fingerprint = buildTransactionImportFingerprint(
      syntheticTransaction({
        payment_method: "cash",
        paymentMethod: "card",
      }),
    );

    expect(JSON.parse(fingerprint)[7]).toBe("cash");
  });
});

describe("filterDuplicateImportTransactions", () => {
  it("splits imported rows into unique and duplicates against existing", () => {
    const existing = [syntheticTransaction({ description: "Existing" })];
    const imported = [
      syntheticTransaction({ description: "Existing" }),
      syntheticTransaction({ description: "Fresh" }),
    ];

    expect(filterDuplicateImportTransactions(imported, existing)).toEqual({
      unique: [imported[1]],
      duplicates: [imported[0]],
    });
  });

  it("dedupes repeated rows within the imported batch itself", () => {
    const first = syntheticTransaction({ description: "Same" });
    const second = syntheticTransaction({ description: "Same" });
    const third = syntheticTransaction({ description: "Other" });

    expect(filterDuplicateImportTransactions([first, second, third], [])).toEqual({
      unique: [first, third],
      duplicates: [second],
    });
  });

  it("treats snake/camel equivalent rows as duplicates", () => {
    const existing = [
      {
        date: "2024-09-01",
        amount: 9,
        currency: "ILS",
        type: "expense",
        category: "misc",
        description: "Match me",
        recipient: null,
        paymentMethod: "card",
        isChomesh: false,
      },
    ];
    const imported = [
      syntheticTransaction({
        date: "2024-09-01",
        amount: 9,
        category: "misc",
        description: "Match me",
        payment_method: "card",
      }),
    ];

    expect(filterDuplicateImportTransactions(imported, existing)).toEqual({
      unique: [],
      duplicates: imported,
    });
  });

  it("returns all unique when nothing overlaps", () => {
    const imported = [
      syntheticTransaction({ description: "A" }),
      syntheticTransaction({ description: "B" }),
    ];

    expect(filterDuplicateImportTransactions(imported, [])).toEqual({
      unique: imported,
      duplicates: [],
    });
  });
});

describe("import progress totals", () => {
  it("counts web progress as recurring + 2x transactions", () => {
    expect(getWebImportProgressTotal(3, 4)).toBe(11);
    expect(getWebImportProgressTotal(0, 0)).toBe(0);
  });

  it("counts desktop progress as recurring + transactions", () => {
    expect(getDesktopImportProgressTotal(3, 4)).toBe(7);
    expect(getDesktopImportProgressTotal(0, 5)).toBe(5);
  });
});
