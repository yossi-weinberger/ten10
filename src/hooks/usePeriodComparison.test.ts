// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_TIME_START_DATE } from "@/lib/utils/date-range";
import type { DateRangeObject, DateRangeSelectionType } from "./useDateControls";
import type { Platform } from "@/contexts/PlatformContext";
import type { User } from "@/contexts/AuthContext";

const fetchAnalyticsRangeStats = vi.fn();
const getPreviousPeriodRange = vi.fn();
const useEffectiveCalendarType = vi.fn((): "gregorian" | "hebrew" => "gregorian");
const loggerError = vi.fn();

let lastDbFetchTimestamp = 0;

vi.mock("@/lib/data-layer", () => ({
  fetchAnalyticsRangeStats: (...args: unknown[]) =>
    fetchAnalyticsRangeStats(...args),
}));

vi.mock("@/lib/utils/date-range", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils/date-range")>();
  return {
    ...actual,
    getPreviousPeriodRange: (...args: unknown[]) =>
      getPreviousPeriodRange(...args),
  };
});

vi.mock("@/lib/calendar/calendar-preview", () => ({
  useEffectiveCalendarType: () => useEffectiveCalendarType(),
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

import { usePeriodComparison } from "./usePeriodComparison";

const activeRange: DateRangeObject = {
  startDate: "2026-11-01",
  endDate: "2026-11-30",
  label: "month",
};

const previousRange = {
  startDate: "2026-10-01",
  endDate: "2026-10-30",
};

function user(id = "user-1"): User {
  return { id } as User;
}

function renderComparison(options?: {
  range?: DateRangeObject;
  selection?: DateRangeSelectionType;
  user?: User | null;
  platform?: Platform | undefined;
  omitPlatform?: boolean;
}) {
  const platform = options?.omitPlatform
    ? undefined
    : (options?.platform ?? "web");

  return renderHook(() =>
    usePeriodComparison(
      options?.range ?? activeRange,
      options?.selection ?? "month",
      options?.user === undefined ? user() : options.user,
      platform,
    ),
  );
}

describe("usePeriodComparison", () => {
  beforeEach(() => {
    lastDbFetchTimestamp = 1_700_000_000_000;
    fetchAnalyticsRangeStats.mockReset();
    getPreviousPeriodRange.mockReset();
    useEffectiveCalendarType.mockReset();
    useEffectiveCalendarType.mockReturnValue("gregorian");
    loggerError.mockReset();

    getPreviousPeriodRange.mockReturnValue(previousRange);
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 1_200,
      total_expenses: 400,
      total_donations: 80,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts idle until the previous-period fetch settles", async () => {
    let resolveStats!: (value: {
      total_income: number;
      total_expenses: number;
    }) => void;
    fetchAnalyticsRangeStats.mockReturnValue(
      new Promise((resolve) => {
        resolveStats = resolve;
      }),
    );

    const { result } = renderComparison();

    await waitFor(() => expect(result.current.isLoading).toBe(true));
    expect(result.current.prevIncome).toBeNull();
    expect(result.current.prevExpenses).toBeNull();

    await act(async () => {
      resolveStats({ total_income: 900, total_expenses: 250 });
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBe(900);
    expect(result.current.prevExpenses).toBe(250);
    expect(getPreviousPeriodRange).toHaveBeenCalledWith(
      "2026-11-01",
      "2026-11-30",
      { selection: "month", calendarType: "gregorian" },
    );
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
      "2026-10-01",
      "2026-10-30",
    );
  });

  it("returns previous totals used for positive period deltas", async () => {
    const { result } = renderComparison();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBe(1_200);
    expect(result.current.prevExpenses).toBe(400);

    // Consumers compute ((current - prev) / prev) * 100 only when prev > 0.
    const currentIncome = 1_500;
    const incomeDeltaPct =
      ((currentIncome - result.current.prevIncome!) /
        result.current.prevIncome!) *
      100;
    expect(incomeDeltaPct).toBe(25);
  });

  it("surfaces a zero previous income so consumers can avoid divide-by-zero", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 0,
      total_expenses: 0,
      total_donations: 0,
    });

    const { result } = renderComparison();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBe(0);
    expect(result.current.prevExpenses).toBe(0);

    const currentIncome = 100;
    const safeDelta =
      result.current.prevIncome != null &&
      result.current.prevIncome > 0 &&
      currentIncome > 0
        ? ((currentIncome - result.current.prevIncome) /
            result.current.prevIncome) *
          100
        : null;
    expect(safeDelta).toBeNull();
  });

  it("clears comparison values for the all-time range without fetching", async () => {
    const { result } = renderComparison({
      range: {
        startDate: ALL_TIME_START_DATE,
        endDate: "2026-11-30",
        label: "all",
      },
      selection: "all",
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBeNull();
    expect(result.current.prevExpenses).toBeNull();
    expect(getPreviousPeriodRange).not.toHaveBeenCalled();
    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
  });

  it("clears values on web when the user is signed out", async () => {
    const { result } = renderComparison({ user: null });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBeNull();
    expect(result.current.prevExpenses).toBeNull();
    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
  });

  it("does not fetch while the platform is still loading or undefined", async () => {
    const loading = renderComparison({ platform: "loading" });
    const undefinedPlatform = renderComparison({ omitPlatform: true });

    expect(loading.result.current.prevIncome).toBeNull();
    expect(undefinedPlatform.result.current.prevIncome).toBeNull();
    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
  });

  it("fetches on desktop without requiring a user id", async () => {
    const { result } = renderComparison({
      platform: "desktop",
      user: null,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBe(1_200);
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledTimes(1);
  });

  it("maps missing stats fields to null previous values", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(null);

    const { result } = renderComparison();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBeNull();
    expect(result.current.prevExpenses).toBeNull();
  });

  it("logs and clears values when the previous-period fetch rejects", async () => {
    fetchAnalyticsRangeStats.mockRejectedValue(new Error("network down"));

    const { result } = renderComparison();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.prevIncome).toBeNull();
    expect(result.current.prevExpenses).toBeNull();
    expect(loggerError).toHaveBeenCalled();
  });

  it("skips the fetch when no previous period can be derived", async () => {
    getPreviousPeriodRange.mockReturnValue(null);

    renderComparison({ selection: "custom" });

    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
  });

  it("does not write after unmount when a slow fetch resolves", async () => {
    let resolveStats!: (value: {
      total_income: number;
      total_expenses: number;
    }) => void;
    fetchAnalyticsRangeStats.mockReturnValue(
      new Promise((resolve) => {
        resolveStats = resolve;
      }),
    );

    const { result, unmount } = renderComparison();
    await waitFor(() => expect(result.current.isLoading).toBe(true));
    unmount();

    await act(async () => {
      resolveStats({ total_income: 50, total_expenses: 10 });
    });

    expect(result.current.prevIncome).toBeNull();
  });

  it("refetches when lastDbFetchTimestamp changes", async () => {
    const { result, rerender } = renderComparison();
    await waitFor(() => expect(result.current.prevIncome).toBe(1_200));
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledTimes(1);

    fetchAnalyticsRangeStats.mockResolvedValue({
      total_income: 2_000,
      total_expenses: 500,
    });
    lastDbFetchTimestamp = 1_700_000_000_999;
    rerender();

    await waitFor(() => expect(result.current.prevIncome).toBe(2_000));
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledTimes(2);
  });

  it("passes the effective calendar type into previous-period math", async () => {
    useEffectiveCalendarType.mockReturnValue("hebrew");
    const { result } = renderComparison({ selection: "year" });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(getPreviousPeriodRange).toHaveBeenCalledWith(
      "2026-11-01",
      "2026-11-30",
      { selection: "year", calendarType: "hebrew" },
    );
  });
});
