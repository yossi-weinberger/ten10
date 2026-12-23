import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Transaction } from "@/types/transaction";

const invoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke,
}));

import {
  EMPTY_DESKTOP_TABLE_FILTERS,
  invokeDesktopFilteredTransactions,
  invokeDesktopFilteredTransactionsAllPages,
} from "./desktop-filtered-transactions-invoke";

function fakeTransaction(id: string): Transaction {
  return {
    id,
    user_id: "user-1",
    created_at: "2024-01-01T00:00:00.000Z",
    updated_at: "2024-01-01T00:00:00.000Z",
    date: "2024-01-15",
    amount: 10,
    currency: "ILS",
    description: id,
    type: "expense",
    category: "food",
    is_chomesh: false,
    recipient: null,
    payment_method: "cash",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  invoke.mockResolvedValue({ transactions: [], totalCount: 0 });
});

describe("EMPTY_DESKTOP_TABLE_FILTERS", () => {
  it("matches an empty interactive table filter payload", () => {
    expect(EMPTY_DESKTOP_TABLE_FILTERS).toEqual({
      search: null,
      dateFrom: null,
      dateTo: null,
      types: null,
      paymentMethods: null,
      showOnly: null,
      recurringStatuses: null,
      recurringFrequencies: null,
    });
  });
});

describe("invokeDesktopFilteredTransactions", () => {
  it("invokes the Tauri handler with merged default args", async () => {
    invoke.mockResolvedValueOnce({
      transactions: [fakeTransaction("t1")],
      totalCount: 1,
    });

    const result = await invokeDesktopFilteredTransactions();

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("get_filtered_transactions_handler", {
      args: {
        filters: EMPTY_DESKTOP_TABLE_FILTERS,
        pagination: { page: 1, limit: 10_000 },
        sorting: { field: "date", direction: "desc" },
      },
    });
    expect(result).toEqual({
      transactions: [fakeTransaction("t1")],
      totalCount: 1,
    });
  });

  it("merges partial filters, pagination, and sorting over defaults", async () => {
    await invokeDesktopFilteredTransactions({
      filters: {
        search: "rent",
        dateFrom: "2024-01-01",
        types: ["expense"],
      },
      pagination: { page: 3, limit: 50 },
      sorting: { field: "amount", direction: "asc" },
    });

    expect(invoke).toHaveBeenCalledWith("get_filtered_transactions_handler", {
      args: {
        filters: {
          ...EMPTY_DESKTOP_TABLE_FILTERS,
          search: "rent",
          dateFrom: "2024-01-01",
          types: ["expense"],
        },
        pagination: { page: 3, limit: 50 },
        sorting: { field: "amount", direction: "asc" },
      },
    });
  });

  it("propagates invoke failures to the caller", async () => {
    invoke.mockRejectedValueOnce(new Error("tauri unavailable"));

    await expect(invokeDesktopFilteredTransactions()).rejects.toThrow(
      "tauri unavailable",
    );
  });
});

describe("invokeDesktopFilteredTransactionsAllPages", () => {
  it("returns an empty list when the first page is empty", async () => {
    invoke.mockResolvedValueOnce({ transactions: [], totalCount: 0 });

    await expect(invokeDesktopFilteredTransactionsAllPages()).resolves.toEqual(
      [],
    );
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("stops after one page when the batch covers totalCount", async () => {
    invoke.mockResolvedValueOnce({
      transactions: [fakeTransaction("a"), fakeTransaction("b")],
      totalCount: 2,
    });

    const rows = await invokeDesktopFilteredTransactionsAllPages({
      filters: { search: "food" },
      sorting: { field: "amount", direction: "asc" },
    });

    expect(rows.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("get_filtered_transactions_handler", {
      args: {
        filters: {
          ...EMPTY_DESKTOP_TABLE_FILTERS,
          search: "food",
        },
        pagination: { page: 1, limit: 10_000 },
        sorting: { field: "amount", direction: "asc" },
      },
    });
  });

  it("walks pages until all.length reaches totalCount", async () => {
    const pageOne = Array.from({ length: 10_000 }, (_, index) =>
      fakeTransaction(`p1-${index}`),
    );
    const pageTwo = [fakeTransaction("p2-0"), fakeTransaction("p2-1")];

    invoke
      .mockResolvedValueOnce({ transactions: pageOne, totalCount: 10_002 })
      .mockResolvedValueOnce({ transactions: pageTwo, totalCount: 10_002 });

    const rows = await invokeDesktopFilteredTransactionsAllPages();

    expect(rows).toHaveLength(10_002);
    expect(rows[0]?.id).toBe("p1-0");
    expect(rows[10_000]?.id).toBe("p2-0");
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke).toHaveBeenNthCalledWith(
      2,
      "get_filtered_transactions_handler",
      {
        args: expect.objectContaining({
          pagination: { page: 2, limit: 10_000 },
        }),
      },
    );
  });

  it("stops when a later page returns an empty batch even if totalCount is higher", async () => {
    invoke
      .mockResolvedValueOnce({
        transactions: [fakeTransaction("only")],
        totalCount: 5,
      })
      .mockResolvedValueOnce({
        transactions: [],
        totalCount: 5,
      });

    // Force a second request by returning fewer rows than totalCount.
    const rows = await invokeDesktopFilteredTransactionsAllPages();

    expect(rows.map(({ id }) => id)).toEqual(["only"]);
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("treats a missing transactions array as an empty batch", async () => {
    invoke.mockResolvedValueOnce({ totalCount: 0 });

    await expect(invokeDesktopFilteredTransactionsAllPages()).resolves.toEqual(
      [],
    );
  });

  it("propagates an error from a later page", async () => {
    const pageOne = Array.from({ length: 10_000 }, (_, index) =>
      fakeTransaction(`x-${index}`),
    );
    invoke
      .mockResolvedValueOnce({ transactions: pageOne, totalCount: 10_001 })
      .mockRejectedValueOnce(new Error("page 2 failed"));

    await expect(invokeDesktopFilteredTransactionsAllPages()).rejects.toThrow(
      "page 2 failed",
    );
  });
});
