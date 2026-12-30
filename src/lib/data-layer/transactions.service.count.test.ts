import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetPlatform,
  mockFrom,
  mockSelect,
  mockInvokeTauri,
  mockLoggerError,
} = vi.hoisted(() => ({
  mockGetPlatform: vi.fn(),
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockInvokeTauri: vi.fn(),
  mockLoggerError: vi.fn(),
}));

vi.mock("../platformManager", () => ({
  getPlatform: () => mockGetPlatform(),
}));
vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));
vi.mock("@/lib/tauri-invoke", () => ({
  invokeTauri: (...args: unknown[]) => mockInvokeTauri(...args),
}));
vi.mock("../store", () => ({
  useDonationStore: {
    getState: () => ({
      setLastDbFetchTimestamp: vi.fn(),
    }),
  },
}));
vi.mock("@/lib/logger", () => ({
  logger: {
    log: vi.fn(),
    warn: vi.fn(),
    error: (...args: unknown[]) => mockLoggerError(...args),
  },
}));
vi.mock("@/lib/analytics/productAnalytics", () => ({
  trackProductEvent: vi.fn(),
}));
vi.mock("./paymentMethods.service", () => ({
  clearPaymentMethodCache: vi.fn(),
}));
vi.mock("@/lib/tableTransactions/desktop-filtered-transactions-invoke", () => ({
  invokeDesktopFilteredTransactions: vi.fn(),
  invokeDesktopFilteredTransactionsAllPages: vi.fn(),
}));

import {
  getTransactionsCount,
  getTransactionsCountStrict,
  hasAnyTransaction,
} from "./transactions.service";

beforeEach(() => {
  vi.clearAllMocks();
  mockFrom.mockReturnValue({
    select: (...args: unknown[]) => mockSelect(...args),
  });
});

describe("getTransactionsCount", () => {
  it("returns the web head-count on success", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: 4, error: null });

    await expect(getTransactionsCount()).resolves.toBe(4);
    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(mockSelect).toHaveBeenCalledWith("*", { count: "exact", head: true });
  });

  it("returns 0 when the web count query fails", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({
      count: null,
      error: { message: "count failed" },
    });

    await expect(getTransactionsCount()).resolves.toBe(0);
    expect(mockLoggerError).toHaveBeenCalled();
  });

  it("returns 0 when the web count is null without an error", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: null, error: null });

    await expect(getTransactionsCount()).resolves.toBe(0);
    expect(mockLoggerError).not.toHaveBeenCalled();
  });

  it("returns NaN when the web count is NaN without an error", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: Number.NaN, error: null });

    await expect(getTransactionsCount()).resolves.toBeNaN();
    expect(mockLoggerError).not.toHaveBeenCalled();
  });

  it("returns the desktop Tauri count on success", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(7);

    await expect(getTransactionsCount()).resolves.toBe(7);
    expect(mockInvokeTauri).toHaveBeenCalledWith("get_transactions_count");
  });

  it("returns 0 when the desktop count command fails", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockRejectedValue(new Error("sqlite unavailable"));

    await expect(getTransactionsCount()).resolves.toBe(0);
    expect(mockLoggerError).toHaveBeenCalled();
  });
});

describe("getTransactionsCountStrict", () => {
  it("returns the web head-count on success", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: 2, error: null });

    await expect(getTransactionsCountStrict()).resolves.toBe(2);
  });

  it("throws when the web count query fails", async () => {
    mockGetPlatform.mockReturnValue("web");
    const queryError = { message: "count failed" };
    mockSelect.mockResolvedValue({ count: null, error: queryError });

    await expect(getTransactionsCountStrict()).rejects.toEqual(queryError);
  });

  it("throws when the web count is null without an error", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: null, error: null });

    await expect(getTransactionsCountStrict()).rejects.toThrow(
      "Transaction count is unknown",
    );
  });

  it("throws when the web count is NaN without an error", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: Number.NaN, error: null });

    await expect(getTransactionsCountStrict()).rejects.toThrow(
      "Transaction count is unknown",
    );
  });

  it("throws when the web count is Infinity without an error", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({
      count: Number.POSITIVE_INFINITY,
      error: null,
    });

    await expect(getTransactionsCountStrict()).rejects.toThrow(
      "Transaction count is unknown",
    );
  });

  it("returns the desktop Tauri count on success", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(3);

    await expect(getTransactionsCountStrict()).resolves.toBe(3);
    expect(mockInvokeTauri).toHaveBeenCalledWith("get_transactions_count");
  });

  it("throws when the desktop count command fails", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    const commandError = new Error("sqlite unavailable");
    mockInvokeTauri.mockRejectedValue(commandError);

    await expect(getTransactionsCountStrict()).rejects.toBe(commandError);
  });

  it("throws when the desktop count is NaN", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(Number.NaN);

    await expect(getTransactionsCountStrict()).rejects.toThrow(
      "Transaction count is unknown",
    );
  });

  it("throws when the desktop count is Infinity", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvokeTauri.mockResolvedValue(Number.POSITIVE_INFINITY);

    await expect(getTransactionsCountStrict()).rejects.toThrow(
      "Transaction count is unknown",
    );
  });
});

describe("hasAnyTransaction", () => {
  it("returns false when the count is 0 so the currency lock can unlock", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: 0, error: null });

    await expect(hasAnyTransaction()).resolves.toBe(false);
  });

  it("returns true when the count is greater than 0 so the currency lock stays locked", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: 3, error: null });

    await expect(hasAnyTransaction()).resolves.toBe(true);
  });

  it("returns true when the web count is NaN so an unknown count stays locked", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: Number.NaN, error: null });

    await expect(hasAnyTransaction()).resolves.toBe(true);
  });

  it("returns true when the web count is null so an unknown count stays locked", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({ count: null, error: null });

    await expect(hasAnyTransaction()).resolves.toBe(true);
  });

  it("returns true when the count query fails so an unknown count stays locked", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockSelect.mockResolvedValue({
      count: null,
      error: { message: "count failed" },
    });

    await expect(hasAnyTransaction()).resolves.toBe(true);
    expect(mockLoggerError).toHaveBeenCalled();
  });
});
