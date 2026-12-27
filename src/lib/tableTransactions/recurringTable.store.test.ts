import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction } from "@/types/transaction";

const mockFetchAllRecurring = vi.fn();
const mockDeleteRecurringBulk = vi.fn();
const mockUpdateRecurringBulk = vi.fn();

vi.mock("./recurringTable.service", () => ({
  fetchAllRecurring: (...args: unknown[]) => mockFetchAllRecurring(...args),
  deleteRecurringBulk: (...args: unknown[]) => mockDeleteRecurringBulk(...args),
  updateRecurringBulk: (...args: unknown[]) => mockUpdateRecurringBulk(...args),
}));
vi.mock("@/lib/logger", () => ({
  logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { useRecurringTableStore } from "./recurringTable.store";

const initialSort = { field: "next_due_date", direction: "asc" as const };
const initialFilters = {
  search: "",
  statuses: [] as string[],
  types: [] as string[],
  frequencies: [] as string[],
};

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

function fakeRecurring(
  overrides: Partial<RecurringTransaction> & { id: string },
): RecurringTransaction {
  return {
    status: "active",
    start_date: "2024-01-01",
    next_due_date: "2024-02-01",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    execution_count: 0,
    amount: 50,
    currency: "ILS",
    type: "expense",
    description: "Rent",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchAllRecurring.mockResolvedValue([]);
  mockDeleteRecurringBulk.mockResolvedValue(undefined);
  mockUpdateRecurringBulk.mockResolvedValue(undefined);
  useRecurringTableStore.getState().resetStore();
});

describe("useRecurringTableStore initial state", () => {
  it("starts idle with default sorting and empty filters", () => {
    const state = useRecurringTableStore.getState();

    expect(state.recurring).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.bulkLoading).toBe(false);
    expect(state.bulkError).toBeNull();
    expect(state.sorting).toEqual(initialSort);
    expect(state.filters).toEqual(initialFilters);
  });
});

describe("useRecurringTableStore filters and sorting", () => {
  it("merges partial filters", () => {
    useRecurringTableStore.getState().setFilters({
      search: "rent",
      statuses: ["active"],
    });

    expect(useRecurringTableStore.getState().filters).toEqual({
      ...initialFilters,
      search: "rent",
      statuses: ["active"],
    });
  });

  it("resets filters without touching sorting", () => {
    useRecurringTableStore.getState().setFilters({
      search: "rent",
      types: ["donation"],
      frequencies: ["weekly"],
    });
    useRecurringTableStore.getState().setSorting("amount");

    useRecurringTableStore.getState().resetFilters();

    expect(useRecurringTableStore.getState().filters).toEqual(initialFilters);
    expect(useRecurringTableStore.getState().sorting).toEqual({
      field: "amount",
      direction: "asc",
    });
  });

  it("toggles direction for the same field and resets to asc for a new field", () => {
    useRecurringTableStore.getState().setSorting("next_due_date");
    expect(useRecurringTableStore.getState().sorting).toEqual({
      field: "next_due_date",
      direction: "desc",
    });

    useRecurringTableStore.getState().setSorting("next_due_date");
    expect(useRecurringTableStore.getState().sorting).toEqual({
      field: "next_due_date",
      direction: "asc",
    });

    useRecurringTableStore.getState().setSorting("amount");
    expect(useRecurringTableStore.getState().sorting).toEqual({
      field: "amount",
      direction: "asc",
    });
  });
});

describe("useRecurringTableStore fetchRecurring", () => {
  it("loads rows with the current sorting and filters", async () => {
    useRecurringTableStore.getState().setFilters({ search: "rent" });
    useRecurringTableStore.getState().setSorting("amount");
    mockFetchAllRecurring.mockResolvedValueOnce([
      fakeRecurring({ id: "r1" }),
    ]);

    await useRecurringTableStore.getState().fetchRecurring();

    expect(mockFetchAllRecurring).toHaveBeenCalledWith(
      { field: "amount", direction: "asc" },
      {
        search: "rent",
        statuses: [],
        types: [],
        frequencies: [],
      },
    );
    expect(
      useRecurringTableStore.getState().recurring.map(({ id }) => id),
    ).toEqual(["r1"]);
    expect(useRecurringTableStore.getState().loading).toBe(false);
    expect(useRecurringTableStore.getState().error).toBeNull();
  });

  it("keeps a plain-object error message without rejecting by default", async () => {
    mockFetchAllRecurring.mockRejectedValue({ message: "query failed" });

    await expect(
      useRecurringTableStore.getState().fetchRecurring(),
    ).resolves.toBeUndefined();

    expect(useRecurringTableStore.getState().error).toBe("query failed");
    expect(useRecurringTableStore.getState().loading).toBe(false);
  });

  it("rethrows when rejectOnError is set", async () => {
    mockFetchAllRecurring.mockRejectedValue(new Error("network"));

    await expect(
      useRecurringTableStore.getState().fetchRecurring(true),
    ).rejects.toThrow("network");

    expect(useRecurringTableStore.getState().error).toBe("network");
  });

  it("commits only the latest fetch when requests resolve out of order", async () => {
    const older = createDeferred<RecurringTransaction[]>();
    const newer = createDeferred<RecurringTransaction[]>();
    mockFetchAllRecurring
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise);

    const olderFetch = useRecurringTableStore.getState().fetchRecurring();
    const newerFetch = useRecurringTableStore.getState().fetchRecurring();

    newer.resolve([fakeRecurring({ id: "new" })]);
    await newerFetch;
    older.resolve([fakeRecurring({ id: "old" })]);
    await olderFetch;

    expect(
      useRecurringTableStore.getState().recurring.map(({ id }) => id),
    ).toEqual(["new"]);
    expect(useRecurringTableStore.getState().loading).toBe(false);
  });
});

describe("useRecurringTableStore bulk actions", () => {
  it("deletes then refreshes once", async () => {
    await useRecurringTableStore.getState().deleteRecurringBulk(["r1", "r2"]);

    expect(mockDeleteRecurringBulk).toHaveBeenCalledWith(["r1", "r2"]);
    expect(mockFetchAllRecurring).toHaveBeenCalledTimes(1);
    expect(useRecurringTableStore.getState().bulkLoading).toBe(false);
    expect(useRecurringTableStore.getState().bulkError).toBeNull();
  });

  it("updates then refreshes once", async () => {
    const patch = { payment_method: "card" } as const;

    await useRecurringTableStore
      .getState()
      .updateRecurringBulk(["r1"], patch);

    expect(mockUpdateRecurringBulk).toHaveBeenCalledWith(["r1"], patch);
    expect(mockFetchAllRecurring).toHaveBeenCalledTimes(1);
    expect(useRecurringTableStore.getState().bulkLoading).toBe(false);
  });

  it.each([
    [
      "delete",
      mockDeleteRecurringBulk,
      () => useRecurringTableStore.getState().deleteRecurringBulk(["r1"]),
    ],
    [
      "update",
      mockUpdateRecurringBulk,
      () =>
        useRecurringTableStore.getState().updateRecurringBulk(["r1"], {
          payment_method: "cash",
        }),
    ],
  ])(
    "rejects bulk %s failures without refreshing",
    async (_label, mutation, mutate) => {
      mutation.mockRejectedValue(new Error("bulk failed"));

      await expect(mutate()).rejects.toThrow("bulk failed");

      expect(mockFetchAllRecurring).not.toHaveBeenCalled();
      expect(useRecurringTableStore.getState().bulkError).toBe("bulk failed");
      expect(useRecurringTableStore.getState().bulkLoading).toBe(false);
    },
  );

  it.each([
    [
      "delete",
      () => useRecurringTableStore.getState().deleteRecurringBulk(["r1"]),
    ],
    [
      "update",
      () =>
        useRecurringTableStore.getState().updateRecurringBulk(["r1"], {
          payment_method: "card",
        }),
    ],
  ])(
    "returns a refresh warning for bulk %s when refresh fails",
    async (_label, mutate) => {
      mockFetchAllRecurring.mockRejectedValue({ message: "refresh failed" });

      await expect(mutate()).resolves.toEqual({
        refreshError: "refresh failed",
      });

      expect(useRecurringTableStore.getState().error).toBe("refresh failed");
      expect(useRecurringTableStore.getState().bulkError).toBeNull();
      expect(useRecurringTableStore.getState().bulkLoading).toBe(false);
    },
  );

  it("rejects a second bulk action while one is pending", async () => {
    const pending = createDeferred();
    mockDeleteRecurringBulk.mockReturnValueOnce(pending.promise);

    const first = useRecurringTableStore
      .getState()
      .deleteRecurringBulk(["r1"]);
    const second = useRecurringTableStore
      .getState()
      .updateRecurringBulk(["r2"], { payment_method: "card" });

    await expect(second).rejects.toThrow("Bulk action already in progress");
    expect(mockUpdateRecurringBulk).not.toHaveBeenCalled();

    pending.resolve(undefined);
    await first;
    expect(useRecurringTableStore.getState().bulkLoading).toBe(false);
  });
});

describe("useRecurringTableStore resetStore", () => {
  it("clears rows, errors, and filter/sort state", () => {
    useRecurringTableStore.setState({
      recurring: [fakeRecurring({ id: "r1" })],
      loading: true,
      error: "err",
      bulkLoading: true,
      bulkError: "bulk",
      sorting: { field: "amount", direction: "desc" },
      filters: {
        search: "x",
        statuses: ["paused"],
        types: ["expense"],
        frequencies: ["weekly"],
      },
    });

    useRecurringTableStore.getState().resetStore();

    const state = useRecurringTableStore.getState();
    expect(state.recurring).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.bulkLoading).toBe(false);
    expect(state.bulkError).toBeNull();
    expect(state.sorting).toEqual(initialSort);
    expect(state.filters).toEqual(initialFilters);
  });

  it("invalidates an in-flight fetch so a late response is ignored", async () => {
    const pending = createDeferred<RecurringTransaction[]>();
    mockFetchAllRecurring.mockReturnValueOnce(pending.promise);

    const fetchPromise = useRecurringTableStore.getState().fetchRecurring();
    useRecurringTableStore.getState().resetStore();
    pending.resolve([fakeRecurring({ id: "stale" })]);
    await fetchPromise;

    expect(useRecurringTableStore.getState().recurring).toEqual([]);
    expect(useRecurringTableStore.getState().loading).toBe(false);
  });
});
