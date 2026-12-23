import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Transaction } from "@/types/transaction";
import {
  initialTablePaginationState,
  initialTableSortConfig,
  initialTableTransactionFilters,
} from "./tableTransactions.types";
import { EXPORT_DESKTOP_SAVE_CANCELLED } from "../utils/save-export-file";

const mockFetchTransactions = vi.fn();
const mockUpdateTransaction = vi.fn();
const mockDeleteTransaction = vi.fn();
const mockDeleteTransactionsBulk = vi.fn();
const mockUpdateTransactionsBulk = vi.fn();
const mockGetDataForExport = vi.fn();
const mockExportPdf = vi.fn();
const mockExportExcel = vi.fn();
const mockExportCsv = vi.fn();
const mockTrackProductEvent = vi.fn();

vi.mock("./tableTransactionService", () => ({
  TableTransactionsService: {
    fetchTransactions: (...args: unknown[]) => mockFetchTransactions(...args),
    updateTransaction: (...args: unknown[]) => mockUpdateTransaction(...args),
    deleteTransaction: (...args: unknown[]) => mockDeleteTransaction(...args),
    deleteTransactionsBulk: (...args: unknown[]) =>
      mockDeleteTransactionsBulk(...args),
    updateTransactionsBulk: (...args: unknown[]) =>
      mockUpdateTransactionsBulk(...args),
    getDataForExport: (...args: unknown[]) => mockGetDataForExport(...args),
  },
}));
vi.mock("../utils/export-pdf", () => ({
  exportTransactionsToPDF: (...args: unknown[]) => mockExportPdf(...args),
}));
vi.mock("../utils/export-excel", () => ({
  exportTransactionsToExcel: (...args: unknown[]) => mockExportExcel(...args),
}));
vi.mock("../utils/export-csv", () => ({
  exportTransactionsToCSV: (...args: unknown[]) => mockExportCsv(...args),
}));
vi.mock("../i18n", () => ({ default: { language: "en" } }));
vi.mock("@/lib/logger", () => ({
  logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/analytics/productAnalytics", () => ({
  trackProductEvent: (...args: unknown[]) => mockTrackProductEvent(...args),
}));
vi.mock("@/lib/store", () => ({
  useDonationStore: {
    getState: () => ({
      settings: {
        calendarType: "gregorian",
        showSecondaryDate: false,
      },
    }),
  },
}));
vi.mock("@/lib/calendar/calendar-preview", () => ({
  useCalendarPreview: {
    getState: () => ({ preview: null }),
  },
}));

import { useTableTransactionsStore } from "./tableTransactions.store";

function createDeferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

function fakeTransaction(
  overrides: Partial<Transaction> & { id: string },
): Transaction {
  return {
    user_id: "user-1",
    created_at: "2024-01-01T00:00:00.000Z",
    updated_at: "2024-01-01T00:00:00.000Z",
    date: "2024-01-15",
    amount: 100,
    currency: "ILS",
    description: "Test",
    type: "expense",
    category: "food",
    is_chomesh: false,
    recipient: null,
    payment_method: "cash",
    occurrence_number: 1,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchTransactions.mockResolvedValue({ data: [], totalCount: 0 });
  mockUpdateTransaction.mockResolvedValue(undefined);
  mockDeleteTransaction.mockResolvedValue(undefined);
  mockDeleteTransactionsBulk.mockResolvedValue(undefined);
  mockUpdateTransactionsBulk.mockResolvedValue(undefined);
  mockGetDataForExport.mockResolvedValue({
    transactions: [],
    totalCount: 0,
  });
  mockExportPdf.mockResolvedValue(true);
  mockExportExcel.mockResolvedValue(true);
  mockExportCsv.mockResolvedValue(true);
  useTableTransactionsStore.getState().resetStore();
});

describe("useTableTransactionsStore initial state", () => {
  it("starts with empty rows and default filter/sort/pagination", () => {
    const state = useTableTransactionsStore.getState();

    expect(state.transactions).toEqual([]);
    expect(state.filters).toEqual(initialTableTransactionFilters);
    expect(state.sorting).toEqual(initialTableSortConfig);
    expect(state.pagination).toEqual(initialTablePaginationState);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.exportLoading).toBe(false);
    expect(state.exportError).toBeNull();
    expect(state.bulkLoading).toBe(false);
    expect(state.bulkError).toBeNull();
    expect(state.totalCount).toBe(0);
  });
});

describe("useTableTransactionsStore filters, sorting, and pagination", () => {
  it("merges partial filters without wiping unrelated fields", () => {
    useTableTransactionsStore.getState().setFilters({
      search: "rent",
      types: ["expense"],
    });

    expect(useTableTransactionsStore.getState().filters).toEqual({
      ...initialTableTransactionFilters,
      search: "rent",
      types: ["expense"],
    });
  });

  it("resets filters to the initial filter object", () => {
    useTableTransactionsStore.getState().setFilters({
      search: "rent",
      origin: "ai",
      dateRange: { from: "2024-01-01", to: "2024-01-31" },
    });

    useTableTransactionsStore.getState().resetFiltersState();

    expect(useTableTransactionsStore.getState().filters).toEqual(
      initialTableTransactionFilters,
    );
  });

  it("toggles sort direction when the same field is selected again", () => {
    expect(useTableTransactionsStore.getState().sorting).toEqual({
      field: "date",
      direction: "desc",
    });

    useTableTransactionsStore.getState().setSorting("date");
    expect(useTableTransactionsStore.getState().sorting).toEqual({
      field: "date",
      direction: "asc",
    });

    useTableTransactionsStore.getState().setSorting("date");
    expect(useTableTransactionsStore.getState().sorting).toEqual({
      field: "date",
      direction: "desc",
    });
  });

  it("starts a new field in ascending order", () => {
    useTableTransactionsStore.getState().setSorting("amount");

    expect(useTableTransactionsStore.getState().sorting).toEqual({
      field: "amount",
      direction: "asc",
    });
  });

  it("advances the page only when more rows are available and idle", () => {
    useTableTransactionsStore.setState({
      pagination: {
        currentPage: 1,
        itemsPerPage: 20,
        totalCount: 40,
        hasMore: true,
      },
      loading: false,
      error: null,
    });

    useTableTransactionsStore.getState().setLoadMorePagination();

    expect(useTableTransactionsStore.getState().pagination.currentPage).toBe(2);
  });

  it("does not advance pagination while loading, when exhausted, or on error", () => {
    useTableTransactionsStore.setState({
      pagination: {
        currentPage: 2,
        itemsPerPage: 20,
        totalCount: 40,
        hasMore: true,
      },
      loading: true,
      error: null,
    });
    useTableTransactionsStore.getState().setLoadMorePagination();
    expect(useTableTransactionsStore.getState().pagination.currentPage).toBe(2);

    useTableTransactionsStore.setState({
      loading: false,
      pagination: {
        currentPage: 2,
        itemsPerPage: 20,
        totalCount: 40,
        hasMore: false,
      },
    });
    useTableTransactionsStore.getState().setLoadMorePagination();
    expect(useTableTransactionsStore.getState().pagination.currentPage).toBe(2);

    useTableTransactionsStore.setState({
      error: "boom",
      pagination: {
        currentPage: 2,
        itemsPerPage: 20,
        totalCount: 80,
        hasMore: true,
      },
    });
    useTableTransactionsStore.getState().setLoadMorePagination();
    expect(useTableTransactionsStore.getState().pagination.currentPage).toBe(2);
  });
});

describe("useTableTransactionsStore fetchTransactions", () => {
  it("aborts when platform is missing or still loading", async () => {
    await useTableTransactionsStore.getState().fetchTransactions(true);
    expect(mockFetchTransactions).not.toHaveBeenCalled();
    expect(useTableTransactionsStore.getState().error).toBe(
      "Platform not determined for fetching transactions.",
    );
    expect(useTableTransactionsStore.getState().loading).toBe(false);

    useTableTransactionsStore.getState().resetStore();
    await useTableTransactionsStore
      .getState()
      .fetchTransactions(true, "loading");
    expect(mockFetchTransactions).not.toHaveBeenCalled();
    expect(useTableTransactionsStore.getState().error).toBe(
      "Platform not determined for fetching transactions.",
    );
  });

  it("skips a non-reset fetch while another fetch is already loading", async () => {
    const pending = createDeferred<{ data: Transaction[]; totalCount: number }>();
    mockFetchTransactions.mockReturnValueOnce(pending.promise);

    const first = useTableTransactionsStore
      .getState()
      .fetchTransactions(true, "web");
    const second = useTableTransactionsStore
      .getState()
      .fetchTransactions(false, "web");

    await second;
    expect(mockFetchTransactions).toHaveBeenCalledTimes(1);

    pending.resolve({ data: [], totalCount: 0 });
    await first;
  });

  it("resets to page 1 and replaces rows on a reset fetch", async () => {
    useTableTransactionsStore.setState({
      transactions: [fakeTransaction({ id: "old" })],
      pagination: {
        currentPage: 3,
        itemsPerPage: 20,
        totalCount: 60,
        hasMore: true,
      },
    });
    mockFetchTransactions.mockResolvedValueOnce({
      data: [fakeTransaction({ id: "fresh" })],
      totalCount: 1,
    });

    await useTableTransactionsStore.getState().fetchTransactions(true, "web");

    expect(mockFetchTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        offset: 0,
        limit: 20,
        platform: "web",
      }),
    );
    expect(
      useTableTransactionsStore.getState().transactions.map(({ id }) => id),
    ).toEqual(["fresh"]);
    expect(useTableTransactionsStore.getState().pagination).toMatchObject({
      currentPage: 1,
      totalCount: 1,
      hasMore: false,
    });
    expect(useTableTransactionsStore.getState().loading).toBe(false);
  });

  it("appends rows when loading the next page", async () => {
    mockFetchTransactions
      .mockResolvedValueOnce({
        data: [fakeTransaction({ id: "a" }), fakeTransaction({ id: "b" })],
        totalCount: 3,
      })
      .mockResolvedValueOnce({
        data: [fakeTransaction({ id: "c" })],
        totalCount: 3,
      });

    await useTableTransactionsStore.getState().fetchTransactions(true, "web");
    useTableTransactionsStore.getState().setLoadMorePagination();
    await useTableTransactionsStore.getState().fetchTransactions(false, "web");

    expect(
      useTableTransactionsStore.getState().transactions.map(({ id }) => id),
    ).toEqual(["a", "b", "c"]);
    expect(mockFetchTransactions).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ offset: 20, limit: 20 }),
    );
    expect(useTableTransactionsStore.getState().pagination.hasMore).toBe(false);
  });

  it("keeps a plain-object error message without rejecting by default", async () => {
    mockFetchTransactions.mockRejectedValue({ message: "query failed" });

    await expect(
      useTableTransactionsStore.getState().fetchTransactions(true, "web"),
    ).resolves.toBeUndefined();

    expect(useTableTransactionsStore.getState().error).toBe("query failed");
    expect(useTableTransactionsStore.getState().loading).toBe(false);
  });

  it("restores prior rows and rethrows when rejectOnError is set on a reset failure", async () => {
    const prior = [fakeTransaction({ id: "keep" })];
    const priorPagination = {
      currentPage: 2,
      itemsPerPage: 20,
      totalCount: 25,
      hasMore: true,
    };
    useTableTransactionsStore.setState({
      transactions: prior,
      pagination: priorPagination,
      totalCount: 25,
    });
    mockFetchTransactions.mockRejectedValue(new Error("network"));

    await expect(
      useTableTransactionsStore
        .getState()
        .fetchTransactions(true, "web", true),
    ).rejects.toThrow("network");

    expect(useTableTransactionsStore.getState().transactions).toEqual(prior);
    expect(useTableTransactionsStore.getState().pagination).toEqual(
      priorPagination,
    );
    expect(useTableTransactionsStore.getState().totalCount).toBe(25);
    expect(useTableTransactionsStore.getState().error).toBe("network");
  });

  it("commits only the latest fetch when requests resolve out of order", async () => {
    const older = createDeferred<{ data: Transaction[]; totalCount: number }>();
    const newer = createDeferred<{ data: Transaction[]; totalCount: number }>();
    mockFetchTransactions
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise);

    const olderFetch = useTableTransactionsStore
      .getState()
      .fetchTransactions(true, "web");
    const newerFetch = useTableTransactionsStore
      .getState()
      .fetchTransactions(true, "web");

    newer.resolve({
      data: [fakeTransaction({ id: "new" })],
      totalCount: 1,
    });
    await newerFetch;
    older.resolve({
      data: [fakeTransaction({ id: "old" })],
      totalCount: 1,
    });
    await olderFetch;

    expect(
      useTableTransactionsStore.getState().transactions.map(({ id }) => id),
    ).toEqual(["new"]);
  });
});

describe("useTableTransactionsStore single-row mutations", () => {
  it("updates local state while preserving occurrence_number when omitted", () => {
    useTableTransactionsStore.setState({
      transactions: [
        fakeTransaction({ id: "t1", description: "Old", occurrence_number: 4 }),
      ],
    });

    useTableTransactionsStore
      .getState()
      .updateTransactionState("t1", { description: "New" });

    const row = useTableTransactionsStore.getState().transactions[0];
    expect(row.description).toBe("New");
    expect(row.occurrence_number).toBe(4);
    expect(row.updated_at).not.toBe("2024-01-01T00:00:00.000Z");
  });

  it("optimistically updates then rolls back and rethrows on service failure", async () => {
    const original = fakeTransaction({
      id: "t1",
      description: "Original",
      amount: 50,
    });
    useTableTransactionsStore.setState({ transactions: [original] });
    mockUpdateTransaction.mockRejectedValue(new Error("update failed"));

    await expect(
      useTableTransactionsStore
        .getState()
        .updateTransaction("t1", { description: "Patched" }, "web"),
    ).rejects.toThrow("update failed");

    expect(mockUpdateTransaction).toHaveBeenCalledWith(
      "t1",
      { description: "Patched" },
      "web",
    );
    expect(useTableTransactionsStore.getState().transactions[0].description).toBe(
      "Original",
    );
    expect(useTableTransactionsStore.getState().error).toBe("update failed");
  });

  it("sets an error and skips the service when the row is missing", async () => {
    await useTableTransactionsStore
      .getState()
      .updateTransaction("missing", { description: "x" }, "web");

    expect(mockUpdateTransaction).not.toHaveBeenCalled();
    expect(useTableTransactionsStore.getState().error).toBe(
      "Transaction to update not found.",
    );
  });

  it("removes a row and decrements counts locally", () => {
    useTableTransactionsStore.setState({
      transactions: [
        fakeTransaction({ id: "t1" }),
        fakeTransaction({ id: "t2" }),
      ],
      totalCount: 2,
      pagination: {
        currentPage: 1,
        itemsPerPage: 20,
        totalCount: 2,
        hasMore: false,
      },
    });

    useTableTransactionsStore.getState().deleteTransactionState("t1");

    expect(
      useTableTransactionsStore.getState().transactions.map(({ id }) => id),
    ).toEqual(["t2"]);
    expect(useTableTransactionsStore.getState().totalCount).toBe(1);
    expect(useTableTransactionsStore.getState().pagination.totalCount).toBe(1);
  });

  it("optimistically deletes then restores state and rethrows on failure", async () => {
    const rows = [
      fakeTransaction({ id: "t1" }),
      fakeTransaction({ id: "t2" }),
    ];
    const pagination = {
      currentPage: 1,
      itemsPerPage: 20,
      totalCount: 2,
      hasMore: false,
    };
    useTableTransactionsStore.setState({
      transactions: rows,
      totalCount: 2,
      pagination,
    });
    mockDeleteTransaction.mockRejectedValue(new Error("delete failed"));

    await expect(
      useTableTransactionsStore.getState().deleteTransaction("t1", "desktop"),
    ).rejects.toThrow("delete failed");

    expect(useTableTransactionsStore.getState().transactions).toEqual(rows);
    expect(useTableTransactionsStore.getState().totalCount).toBe(2);
    expect(useTableTransactionsStore.getState().pagination).toEqual(pagination);
    expect(useTableTransactionsStore.getState().error).toBe("delete failed");
  });

  it("deletes successfully without leaving an error", async () => {
    useTableTransactionsStore.setState({
      transactions: [fakeTransaction({ id: "t1" })],
      totalCount: 1,
      pagination: {
        currentPage: 1,
        itemsPerPage: 20,
        totalCount: 1,
        hasMore: false,
      },
    });

    await useTableTransactionsStore.getState().deleteTransaction("t1", "web");

    expect(mockDeleteTransaction).toHaveBeenCalledWith("t1", "web");
    expect(useTableTransactionsStore.getState().transactions).toEqual([]);
    expect(useTableTransactionsStore.getState().error).toBeNull();
  });
});

describe("useTableTransactionsStore exportTransactions", () => {
  it("exports PDF with calendar settings and tracks success", async () => {
    const rows = [fakeTransaction({ id: "e1" })];
    mockGetDataForExport.mockResolvedValueOnce({
      transactions: rows,
      totalCount: 1,
    });
    useTableTransactionsStore.getState().setFilters({
      dateRange: { from: "2024-02-01", to: "2024-02-28" },
    });

    await useTableTransactionsStore.getState().exportTransactions("pdf", "web");

    expect(mockGetDataForExport).toHaveBeenCalledWith(
      expect.objectContaining({
        dateRange: { from: "2024-02-01", to: "2024-02-28" },
      }),
      "web",
    );
    expect(mockExportPdf).toHaveBeenCalledWith(
      rows,
      {
        dateRange: {
          from: expect.any(Date),
          to: expect.any(Date),
        },
      },
      1,
      "en",
      initialTableSortConfig,
      {
        calendarType: "gregorian",
        showSecondaryDate: false,
      },
    );
    expect(mockTrackProductEvent).toHaveBeenCalledWith("transactions_exported", {
      format: "pdf",
    });
    expect(useTableTransactionsStore.getState().exportLoading).toBe(false);
    expect(useTableTransactionsStore.getState().exportError).toBeNull();
  });

  it("exports excel and csv with the expected filenames", async () => {
    await useTableTransactionsStore
      .getState()
      .exportTransactions("excel", "desktop");
    expect(mockExportExcel).toHaveBeenCalledWith(
      [],
      "Ten10-transactions.xlsx",
      "en",
      expect.any(Object),
    );

    await useTableTransactionsStore.getState().exportTransactions("csv", "web");
    expect(mockExportCsv).toHaveBeenCalledWith(
      [],
      "Ten10-transactions.csv",
      "en",
      expect.any(Object),
    );
  });

  it("records a cancelled desktop save without tracking analytics", async () => {
    mockExportCsv.mockResolvedValueOnce(false);

    await useTableTransactionsStore.getState().exportTransactions("csv", "web");

    expect(useTableTransactionsStore.getState().exportError).toBe(
      EXPORT_DESKTOP_SAVE_CANCELLED,
    );
    expect(mockTrackProductEvent).not.toHaveBeenCalled();
    expect(useTableTransactionsStore.getState().exportLoading).toBe(false);
  });

  it("stores export failures on exportError", async () => {
    mockGetDataForExport.mockRejectedValueOnce(new Error("export boom"));

    await useTableTransactionsStore.getState().exportTransactions("pdf", "web");

    expect(useTableTransactionsStore.getState().exportError).toBe("export boom");
    expect(useTableTransactionsStore.getState().exportLoading).toBe(false);
    expect(mockTrackProductEvent).not.toHaveBeenCalled();
  });
});

describe("useTableTransactionsStore resetStore", () => {
  it("clears mutable state back to defaults", () => {
    useTableTransactionsStore.setState({
      transactions: [fakeTransaction({ id: "t1" })],
      filters: {
        ...initialTableTransactionFilters,
        search: "x",
      },
      sorting: { field: "amount", direction: "asc" },
      pagination: {
        currentPage: 4,
        itemsPerPage: 20,
        totalCount: 80,
        hasMore: true,
      },
      loading: true,
      error: "err",
      exportLoading: true,
      exportError: "export",
      bulkLoading: true,
      bulkError: "bulk",
      totalCount: 80,
    });

    useTableTransactionsStore.getState().resetStore();

    const state = useTableTransactionsStore.getState();
    expect(state.transactions).toEqual([]);
    expect(state.filters).toEqual(initialTableTransactionFilters);
    expect(state.sorting).toEqual(initialTableSortConfig);
    expect(state.pagination).toEqual(initialTablePaginationState);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.exportLoading).toBe(false);
    expect(state.exportError).toBeNull();
    expect(state.bulkLoading).toBe(false);
    expect(state.bulkError).toBeNull();
    expect(state.totalCount).toBe(0);
  });

  it("invalidates an in-flight fetch so a late response is ignored", async () => {
    const pending = createDeferred<{ data: Transaction[]; totalCount: number }>();
    mockFetchTransactions.mockReturnValueOnce(pending.promise);

    const fetchPromise = useTableTransactionsStore
      .getState()
      .fetchTransactions(true, "web");
    useTableTransactionsStore.getState().resetStore();
    pending.resolve({
      data: [fakeTransaction({ id: "stale" })],
      totalCount: 1,
    });
    await fetchPromise;

    expect(useTableTransactionsStore.getState().transactions).toEqual([]);
    expect(useTableTransactionsStore.getState().loading).toBe(false);
  });
});
