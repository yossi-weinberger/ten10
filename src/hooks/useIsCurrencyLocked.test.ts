// @vitest-environment jsdom

import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockHasAnyTransaction } = vi.hoisted(() => ({
  mockHasAnyTransaction: vi.fn(),
}));

vi.mock("@/lib/data-layer/transactions.service", () => ({
  hasAnyTransaction: (...args: unknown[]) => mockHasAnyTransaction(...args),
}));

vi.mock("@/lib/store", () => ({
  useDonationStore: (
    selector: (state: {
      serverCalculatedTotalIncome: number;
      serverCalculatedTotalExpenses: number;
      serverCalculatedTotalDonations: number;
      serverCalculatedTitheBalance: number;
      lastDbFetchTimestamp: number;
    }) => unknown,
  ) =>
    selector({
      serverCalculatedTotalIncome: 0,
      serverCalculatedTotalExpenses: 0,
      serverCalculatedTotalDonations: 0,
      serverCalculatedTitheBalance: 0,
      lastDbFetchTimestamp: 0,
    }),
}));

import { useIsCurrencyLocked } from "./useIsCurrencyLocked";

beforeEach(() => {
  mockHasAnyTransaction.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useIsCurrencyLocked", () => {
  it("unlocks when hasAnyTransaction reports no transactions", async () => {
    mockHasAnyTransaction.mockResolvedValue(false);

    const { result } = renderHook(() => useIsCurrencyLocked());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.isLocked).toBe(false);
  });

  it("locks when hasAnyTransaction reports existing transactions", async () => {
    mockHasAnyTransaction.mockResolvedValue(true);

    const { result } = renderHook(() => useIsCurrencyLocked());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.isLocked).toBe(true);
  });

  it("stays locked when hasAnyTransaction rejects", async () => {
    mockHasAnyTransaction.mockRejectedValue(new Error("count unknown"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { result } = renderHook(() => useIsCurrencyLocked());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.isLocked).toBe(true);
  });
});
