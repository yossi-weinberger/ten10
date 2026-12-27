// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMaaserYearRange } from "@/lib/calendar";

const fetchServerTitheBalanceAsOf = vi.fn();
const fetchAnalyticsRangeStats = vi.fn();
const loggerError = vi.fn();

let lastDbFetchTimestamp = 0;

vi.mock("@/lib/data-layer", () => ({
  fetchServerTitheBalanceAsOf: (...args: unknown[]) =>
    fetchServerTitheBalanceAsOf(...args),
  fetchAnalyticsRangeStats: (...args: unknown[]) =>
    fetchAnalyticsRangeStats(...args),
}));

vi.mock("@/lib/store", () => ({
  useDonationStore: (
    selector: (state: { lastDbFetchTimestamp: number }) => unknown,
  ) => selector({ lastDbFetchTimestamp }),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    error: (...args: unknown[]) => loggerError(...args),
    log: vi.fn(),
    warn: vi.fn(),
  },
}));

import { useMaaserYearSummary } from "./useMaaserYearSummary";

const EMPTY_BALANCE = {
  total_balance: 0,
  maaser_balance: 0,
  chomesh_balance: 0,
};

function balance(
  maaser: number,
  chomesh = 0,
): typeof EMPTY_BALANCE {
  return {
    maaser_balance: maaser,
    chomesh_balance: chomesh,
    total_balance: maaser + chomesh,
  };
}

describe("useMaaserYearSummary", () => {
  beforeEach(() => {
    lastDbFetchTimestamp = 1_700_000_000_000;
    fetchServerTitheBalanceAsOf.mockReset();
    fetchAnalyticsRangeStats.mockReset();
    loggerError.mockReset();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 8, 23, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns an empty summary while the year is loading", () => {
    fetchServerTitheBalanceAsOf.mockReturnValue(new Promise(() => undefined));
    fetchAnalyticsRangeStats.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));
    const range = getMaaserYearRange(5787);

    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.hebrewYear).toBe(5787);
    expect(result.current.currentYear).toBe(5787);
    expect(result.current.summary).toMatchObject({
      range,
      reportEndDate: "2026-09-23",
      isCurrentYear: true,
      opening: EMPTY_BALANCE,
      closing: EMPTY_BALANCE,
      yearDelta: EMPTY_BALANCE,
      incomeInRange: 0,
      donationsInRange: 0,
      estimatedMaaserFromIncome: 0,
    });
    expect(result.current.canGoNext).toBe(false);
  });

  it("builds a year summary with titheable income and opening/closing rollover", async () => {
    const range = getMaaserYearRange(5787);
    const opening = balance(80, 20);
    const closing = balance(170, 20);

    fetchServerTitheBalanceAsOf.mockImplementation(
      async (_userId: string | null, asOfDate: string) => {
        if (asOfDate === range.openingAsOfDate) return opening;
        if (asOfDate === "2026-09-23") return closing;
        return null;
      },
    );
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 3_000,
      titheable_income: 2_500,
      total_donations: 150,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(fetchServerTitheBalanceAsOf).toHaveBeenCalledWith(
      "user-1",
      range.openingAsOfDate,
    );
    expect(fetchServerTitheBalanceAsOf).toHaveBeenCalledWith(
      "user-1",
      "2026-09-23",
    );
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
      range.startDate,
      "2026-09-23",
    );
    expect(result.current.error).toBeNull();
    expect(result.current.summary).toMatchObject({
      range,
      reportEndDate: "2026-09-23",
      isCurrentYear: true,
      opening,
      closing,
      yearDelta: balance(90, 0),
      incomeInRange: 3_000,
      donationsInRange: 150,
      estimatedMaaserFromIncome: 250,
    });
  });

  it("falls back to total income when titheable_income is absent", async () => {
    const range = getMaaserYearRange(5787);
    fetchServerTitheBalanceAsOf.mockResolvedValue(EMPTY_BALANCE);
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 1_000,
      total_donations: 0,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.summary.estimatedMaaserFromIncome).toBe(100);
    expect(result.current.summary.incomeInRange).toBe(1_000);
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
      range.startDate,
      "2026-09-23",
    );
  });

  it("does not advance past the current maaser year", async () => {
    fetchServerTitheBalanceAsOf.mockResolvedValue(balance(10));
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 100,
      total_donations: 0,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.goToNextYear();
    });

    expect(result.current.hebrewYear).toBe(5787);
    expect(result.current.canGoNext).toBe(false);
  });

  it("returns empty summary without fetching when today precedes the selected year", async () => {
    // Mount on the first day of 5788 so the hook initializes at that year,
    // then roll the clock back to the final day of 5787 while keeping the
    // selected hebrewYear ahead of today.
    fetchServerTitheBalanceAsOf.mockResolvedValue(balance(5));
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 50,
      total_donations: 0,
      total_expenses: 0,
    });

    vi.setSystemTime(new Date(2027, 9, 2, 12, 0, 0));
    const { result, rerender } = renderHook(() =>
      useMaaserYearSummary("user-1"),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hebrewYear).toBe(5788);

    fetchServerTitheBalanceAsOf.mockClear();
    fetchAnalyticsRangeStats.mockClear();
    vi.setSystemTime(new Date(2027, 9, 1, 12, 0, 0));
    rerender();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hebrewYear).toBe(5788);
    expect(result.current.summary).toMatchObject({
      incomeInRange: 0,
      donationsInRange: 0,
      opening: EMPTY_BALANCE,
      closing: EMPTY_BALANCE,
      yearDelta: EMPTY_BALANCE,
      estimatedMaaserFromIncome: 0,
    });
    expect(result.current.error).toBeNull();
    expect(fetchServerTitheBalanceAsOf).not.toHaveBeenCalled();
    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
  });

  it("clamps a completed prior year report end to the year end date", async () => {
    const priorRange = getMaaserYearRange(5786);
    fetchServerTitheBalanceAsOf.mockImplementation(
      async (_userId: string | null, asOfDate: string) => {
        if (asOfDate === priorRange.openingAsOfDate) return balance(10);
        if (asOfDate === priorRange.endDate) return balance(40);
        return null;
      },
    );
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 400,
      titheable_income: 400,
      total_donations: 20,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.goToPreviousYear();
    });

    await waitFor(() => expect(result.current.hebrewYear).toBe(5786));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.canGoNext).toBe(true);
    expect(result.current.summary.reportEndDate).toBe(priorRange.endDate);
    expect(result.current.summary.isCurrentYear).toBe(false);
    expect(result.current.summary.yearDelta).toEqual(balance(30));
    expect(result.current.summary.estimatedMaaserFromIncome).toBe(40);
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
      priorRange.startDate,
      priorRange.endDate,
    );
  });

  it("sets load-failed when any balance or stats payload is missing", async () => {
    fetchServerTitheBalanceAsOf
      .mockResolvedValueOnce(balance(1))
      .mockResolvedValueOnce(null);
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 10,
      total_donations: 0,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("load-failed");
    expect(result.current.summary).toMatchObject({
      incomeInRange: 0,
      donationsInRange: 0,
      opening: EMPTY_BALANCE,
      closing: EMPTY_BALANCE,
    });
  });

  it("sets load-failed and logs when the fetch throws", async () => {
    fetchServerTitheBalanceAsOf.mockRejectedValue(new Error("boom"));
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 0,
      total_donations: 0,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary("user-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("load-failed");
    expect(loggerError).toHaveBeenCalled();
    expect(result.current.summary.incomeInRange).toBe(0);
  });

  it("supports a null user id for desktop-style loads", async () => {
    fetchServerTitheBalanceAsOf.mockResolvedValue(EMPTY_BALANCE);
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 0,
      total_donations: 0,
      total_expenses: 0,
    });

    const { result } = renderHook(() => useMaaserYearSummary(null));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(fetchServerTitheBalanceAsOf).toHaveBeenCalledWith(
      null,
      expect.any(String),
    );
    expect(result.current.error).toBeNull();
  });

  it("ignores a stale response after unmount", async () => {
    let resolveOpening!: (value: typeof EMPTY_BALANCE) => void;
    fetchServerTitheBalanceAsOf.mockReturnValue(
      new Promise((resolve) => {
        resolveOpening = resolve;
      }),
    );
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 99,
      total_donations: 1,
      total_expenses: 0,
    });

    const { result, unmount } = renderHook(() =>
      useMaaserYearSummary("user-1"),
    );
    expect(result.current.isLoading).toBe(true);
    unmount();

    await act(async () => {
      resolveOpening(balance(99));
    });

    expect(result.current.isLoading).toBe(true);
  });
});
