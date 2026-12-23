import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction } from "@/types/transaction";
import type { NewRecurringTransaction } from "./recurringTransactions.service";

const {
  mockGetPlatform,
  mockGetUser,
  mockFrom,
  mockRpc,
  mockInvokeTauri,
  mockNanoid,
  mockSetLastDbFetchTimestamp,
  mockClearPaymentMethodCache,
  mockLoggerError,
} = vi.hoisted(() => ({
  mockGetPlatform: vi.fn(),
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
  mockInvokeTauri: vi.fn(),
  mockNanoid: vi.fn(),
  mockSetLastDbFetchTimestamp: vi.fn(),
  mockClearPaymentMethodCache: vi.fn(),
  mockLoggerError: vi.fn(),
}));

vi.mock("../platformManager", () => ({
  getPlatform: () => mockGetPlatform(),
}));
vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));
vi.mock("@/lib/tauri-invoke", () => ({
  invokeTauri: (...args: unknown[]) => mockInvokeTauri(...args),
}));
vi.mock("nanoid", () => ({
  nanoid: (...args: unknown[]) => mockNanoid(...args),
}));
vi.mock("../store", () => ({
  useDonationStore: {
    getState: () => ({
      setLastDbFetchTimestamp: mockSetLastDbFetchTimestamp,
    }),
  },
}));
vi.mock("./paymentMethods.service", () => ({
  clearPaymentMethodCache: () => mockClearPaymentMethodCache(),
}));
vi.mock("@/lib/logger", () => ({
  logger: {
    log: vi.fn(),
    warn: vi.fn(),
    error: (...args: unknown[]) => mockLoggerError(...args),
  },
}));

import {
  bulkDeleteRecurringTransactions,
  bulkUpdateRecurringTransactions,
  createRecurringTransaction,
  getRecurringTransactionById,
  getRecurringTransactions,
} from "./recurringTransactions.service";

function baseDefinition(
  overrides: Partial<NewRecurringTransaction> = {},
): NewRecurringTransaction {
  return {
    start_date: "2026-01-01",
    next_due_date: "2026-01-01",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    day_of_month: 1,
    amount: 100,
    currency: "ILS",
    type: "expense",
    description: "Rent",
    payment_method: " Credit card ",
    ...overrides,
  };
}

function createdRow(
  overrides: Partial<RecurringTransaction> = {},
): RecurringTransaction {
  return {
    id: "rec-web-1",
    user_id: "user-1",
    status: "active",
    start_date: "2026-01-01",
    next_due_date: "2026-01-01",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    day_of_month: 1,
    execution_count: 0,
    amount: 100,
    currency: "ILS",
    type: "expense",
    description: "Rent",
    payment_method: "credit_card",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function mockInsertChain(result: { data: unknown; error: unknown }) {
  const single = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ single });
  const insert = vi.fn().mockReturnValue({ select });
  mockFrom.mockReturnValue({ insert, select: vi.fn() });
  return { insert, select, single };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetUser.mockResolvedValue({
    data: { user: { id: "user-1" } },
    error: null,
  });
  mockNanoid.mockReturnValue("nano-rec-1");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-15T12:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createRecurringTransaction", () => {
  it("creates on web with normalized payment method and authenticated user_id", async () => {
    mockGetPlatform.mockReturnValue("web");
    const row = createdRow();
    const { insert, single } = mockInsertChain({ data: row, error: null });

    const result = await createRecurringTransaction(baseDefinition());

    expect(mockFrom).toHaveBeenCalledWith("recurring_transactions");
    expect(insert).toHaveBeenCalledWith([
      expect.objectContaining({
        amount: 100,
        payment_method: "credit_card",
        user_id: "user-1",
      }),
    ]);
    const inserted = insert.mock.calls[0][0][0];
    expect(inserted).not.toHaveProperty("origin");
    expect(single).toHaveBeenCalledOnce();
    expect(result).toEqual(row);
  });

  it("includes caller id and ai origin on web when provided", async () => {
    mockGetPlatform.mockReturnValue("web");
    const row = createdRow({ id: "stable-id", origin: "ai" });
    const { insert } = mockInsertChain({ data: row, error: null });

    await createRecurringTransaction(
      baseDefinition({ origin: "ai" }),
      "stable-id",
    );

    expect(insert).toHaveBeenCalledWith([
      expect.objectContaining({
        id: "stable-id",
        origin: "ai",
        user_id: "user-1",
      }),
    ]);
  });

  it("omits non-ai origin from the web insert payload", async () => {
    mockGetPlatform.mockReturnValue("web");
    const { insert } = mockInsertChain({
      data: createdRow(),
      error: null,
    });

    await createRecurringTransaction(baseDefinition({ origin: null }));

    const inserted = insert.mock.calls[0][0][0];
    expect(inserted).not.toHaveProperty("origin");
  });

  it("throws when web auth user is missing", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: new Error("session gone"),
    });

    await expect(createRecurringTransaction(baseDefinition())).rejects.toThrow(
      "User not found",
    );
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockLoggerError).toHaveBeenCalled();
  });

  it("throws the Supabase insert error on web", async () => {
    mockGetPlatform.mockReturnValue("web");
    const insertError = new Error("duplicate key");
    mockInsertChain({ data: null, error: insertError });

    await expect(createRecurringTransaction(baseDefinition())).rejects.toBe(
      insertError,
    );
    expect(mockLoggerError).toHaveBeenCalled();
  });

  it("creates on desktop via Tauri with client-generated id and active status", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(undefined);

    const result = await createRecurringTransaction(baseDefinition());

    expect(mockNanoid).toHaveBeenCalledOnce();
    expect(mockInvokeTauri).toHaveBeenCalledWith(
      "add_recurring_transaction_handler",
      {
        recTransaction: expect.objectContaining({
          id: "nano-rec-1",
          user_id: null,
          status: "active",
          execution_count: 0,
          payment_method: "credit_card",
          created_at: "2026-03-15T12:00:00.000Z",
          updated_at: "2026-03-15T12:00:00.000Z",
        }),
      },
    );
    expect(mockGetUser).not.toHaveBeenCalled();
    expect(result.id).toBe("nano-rec-1");
    expect(result.status).toBe("active");
  });

  it("wraps desktop invoke failures", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockRejectedValue(new Error("disk full"));

    await expect(createRecurringTransaction(baseDefinition())).rejects.toThrow(
      "Failed to save recurring transaction to desktop database.",
    );
    expect(mockLoggerError).toHaveBeenCalled();
  });

  it("rejects unsupported platforms", async () => {
    mockGetPlatform.mockReturnValue("loading");

    await expect(createRecurringTransaction(baseDefinition())).rejects.toThrow(
      "Unsupported platform",
    );
  });
});

describe("getRecurringTransactions", () => {
  it("returns rows from Supabase select", async () => {
    const rows = [createdRow(), createdRow({ id: "rec-2" })];
    const select = vi.fn().mockResolvedValue({ data: rows, error: null });
    mockFrom.mockReturnValue({ select });

    await expect(getRecurringTransactions()).resolves.toEqual(rows);
    expect(mockFrom).toHaveBeenCalledWith("recurring_transactions");
    expect(select).toHaveBeenCalledWith("*");
  });

  it("returns an empty array when data is null", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockResolvedValue({ data: null, error: null }),
    });

    await expect(getRecurringTransactions()).resolves.toEqual([]);
  });

  it("throws when the select fails", async () => {
    const selectError = new Error("rls denied");
    mockFrom.mockReturnValue({
      select: vi.fn().mockResolvedValue({ data: null, error: selectError }),
    });

    await expect(getRecurringTransactions()).rejects.toBe(selectError);
    expect(mockLoggerError).toHaveBeenCalled();
  });
});

describe("getRecurringTransactionById", () => {
  it("fetches by RPC on web", async () => {
    mockGetPlatform.mockReturnValue("web");
    const row = createdRow({ id: "rec-9" });
    const single = vi.fn().mockResolvedValue({ data: row, error: null });
    mockRpc.mockReturnValue({ single });

    await expect(getRecurringTransactionById("rec-9")).resolves.toEqual(row);
    expect(mockRpc).toHaveBeenCalledWith("get_recurring_transaction_by_id", {
      p_id: "rec-9",
    });
  });

  it("throws when web RPC returns an error", async () => {
    mockGetPlatform.mockReturnValue("web");
    const rpcError = new Error("not allowed");
    mockRpc.mockReturnValue({
      single: vi.fn().mockResolvedValue({ data: null, error: rpcError }),
    });

    await expect(getRecurringTransactionById("missing")).rejects.toBe(rpcError);
  });

  it("throws when web RPC returns no row", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockReturnValue({
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
    });

    await expect(getRecurringTransactionById("gone")).rejects.toThrow(
      "Recurring transaction with ID gone not found.",
    );
  });

  it("fetches via Tauri on desktop", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    const row = createdRow({ id: "desk-1", user_id: null });
    mockInvokeTauri.mockResolvedValue(row);

    await expect(getRecurringTransactionById("desk-1")).resolves.toEqual(row);
    expect(mockInvokeTauri).toHaveBeenCalledWith(
      "get_recurring_transaction_by_id_handler",
      { id: "desk-1" },
    );
  });

  it("wraps desktop fetch failures", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockRejectedValue(new Error("sqlite error"));

    await expect(getRecurringTransactionById("desk-1")).rejects.toThrow(
      "Failed to fetch recurring transaction with ID desk-1 from desktop database.",
    );
  });

  it("rejects unsupported platforms", async () => {
    mockGetPlatform.mockReturnValue("loading");

    await expect(getRecurringTransactionById("x")).rejects.toThrow(
      "Unsupported platform",
    );
  });
});

describe("bulkDeleteRecurringTransactions", () => {
  it("rejects empty, blank, and duplicate ids before dispatching", async () => {
    mockGetPlatform.mockReturnValue("web");

    await expect(bulkDeleteRecurringTransactions([])).rejects.toThrow(
      "Bulk action requires at least one id",
    );
    await expect(bulkDeleteRecurringTransactions([" ", "r2"])).rejects.toThrow(
      "Bulk action ids must not be empty",
    );
    await expect(
      bulkDeleteRecurringTransactions(["r1", "r1"]),
    ).rejects.toThrow("Bulk action ids must be unique");

    expect(mockGetUser).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockInvokeTauri).not.toHaveBeenCalled();
  });

  it("deletes on web via RPC, verifies count, and clears payment cache", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockResolvedValue({ data: 2, error: null });

    await bulkDeleteRecurringTransactions(["r1", " r2 "]);

    expect(mockRpc).toHaveBeenCalledWith(
      "bulk_delete_user_recurring_transactions",
      {
        p_user_id: "user-1",
        p_ids: ["r1", "r2"],
      },
    );
    expect(mockSetLastDbFetchTimestamp).toHaveBeenCalledTimes(1);
    expect(mockClearPaymentMethodCache).toHaveBeenCalledTimes(1);
  });

  it("deletes on desktop via Tauri and verifies affected count", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(1);

    await bulkDeleteRecurringTransactions(["r1"]);

    expect(mockInvokeTauri).toHaveBeenCalledWith(
      "bulk_delete_recurring_transactions_handler",
      { ids: ["r1"] },
    );
    expect(mockSetLastDbFetchTimestamp).toHaveBeenCalledTimes(1);
    expect(mockClearPaymentMethodCache).toHaveBeenCalledTimes(1);
  });

  it("does not mark success when affected count mismatches", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockResolvedValue({ data: 1, error: null });

    await expect(
      bulkDeleteRecurringTransactions(["r1", "r2"]),
    ).rejects.toThrow(
      "Expected to affect 2 recurring transactions, affected 1",
    );
    expect(mockSetLastDbFetchTimestamp).not.toHaveBeenCalled();
    expect(mockClearPaymentMethodCache).not.toHaveBeenCalled();
  });

  it("throws when affected count payload is not a number", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockResolvedValue({ data: { count: 1 }, error: null });

    await expect(bulkDeleteRecurringTransactions(["r1"])).rejects.toThrow(
      "Bulk action did not return an affected count.",
    );
  });

  it("propagates web RPC errors without mutating caches", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockResolvedValue({ data: null, error: new Error("rls denied") });

    await expect(bulkDeleteRecurringTransactions(["r1"])).rejects.toThrow(
      "rls denied",
    );
    expect(mockSetLastDbFetchTimestamp).not.toHaveBeenCalled();
  });

  it("requires authentication on web", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(bulkDeleteRecurringTransactions(["r1"])).rejects.toThrow(
      "User not authenticated for Supabase operation.",
    );
  });

  it("rejects when platform is not initialized", async () => {
    mockGetPlatform.mockReturnValue("loading");

    await expect(bulkDeleteRecurringTransactions(["r1"])).rejects.toThrow(
      "Cannot bulk delete recurring transactions: Platform not initialized.",
    );
  });
});

describe("bulkUpdateRecurringTransactions", () => {
  it("updates on web with normalized payment method", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockResolvedValue({ data: 2, error: null });

    await bulkUpdateRecurringTransactions(["r1", "r2"], {
      payment_method: " כרטיס אשראי ",
      description: "Updated rent",
    });

    expect(mockRpc).toHaveBeenCalledWith(
      "bulk_update_user_recurring_transactions",
      {
        p_user_id: "user-1",
        p_ids: ["r1", "r2"],
        p_updates: {
          payment_method: "credit_card",
          description: "Updated rent",
        },
      },
    );
    expect(mockSetLastDbFetchTimestamp).toHaveBeenCalledTimes(1);
    expect(mockClearPaymentMethodCache).toHaveBeenCalledTimes(1);
  });

  it("updates on desktop and skips payment cache clear when payment_method untouched", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(1);

    await bulkUpdateRecurringTransactions(["r1"], {
      description: "Only description",
    });

    expect(mockInvokeTauri).toHaveBeenCalledWith(
      "bulk_update_recurring_transactions_handler",
      {
        ids: ["r1"],
        updates: { description: "Only description" },
      },
    );
    expect(mockSetLastDbFetchTimestamp).toHaveBeenCalledTimes(1);
    expect(mockClearPaymentMethodCache).not.toHaveBeenCalled();
  });

  it("rejects oversized category before dispatching", async () => {
    mockGetPlatform.mockReturnValue("desktop");

    await expect(
      bulkUpdateRecurringTransactions(["r1"], {
        category: "a".repeat(51),
      }),
    ).rejects.toThrow("50 character limit");
    expect(mockInvokeTauri).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("does not mark success when desktop affected count mismatches", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(0);

    await expect(
      bulkUpdateRecurringTransactions(["r1"], { description: "x" }),
    ).rejects.toThrow(
      "Expected to affect 1 recurring transactions, affected 0",
    );
    expect(mockSetLastDbFetchTimestamp).not.toHaveBeenCalled();
  });

  it("rejects when platform is not initialized", async () => {
    mockGetPlatform.mockReturnValue("loading");

    await expect(
      bulkUpdateRecurringTransactions(["r1"], { description: "x" }),
    ).rejects.toThrow(
      "Cannot bulk update recurring transactions: Platform not initialized.",
    );
  });
});
