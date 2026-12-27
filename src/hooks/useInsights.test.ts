// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DateRangeObject } from "./useDateControls";
import type { Platform } from "@/contexts/PlatformContext";
import { ALL_TIME_START_DATE } from "@/lib/utils/date-range";

const fetchCategoryBreakdown = vi.fn();
const fetchActiveRecurring = vi.fn();
const fetchAnalyticsBreakdowns = vi.fn();
const fetchDailyHeatmap = vi.fn();
const getCurrentLocalDate = vi.fn(() => "2026-03-15");
const loggerError = vi.fn();

let lastDbFetchTimestamp = 1_700_000_000_000;

vi.mock("@/lib/data-layer/insights.service", () => ({
  fetchCategoryBreakdown: (...args: unknown[]) =>
    fetchCategoryBreakdown(...args),
  fetchActiveRecurring: (...args: unknown[]) => fetchActiveRecurring(...args),
  fetchAnalyticsBreakdowns: (...args: unknown[]) =>
    fetchAnalyticsBreakdowns(...args),
  fetchDailyHeatmap: (...args: unknown[]) => fetchDailyHeatmap(...args),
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

vi.mock("@/lib/utils/local-date", () => ({
  getCurrentLocalDate: () => getCurrentLocalDate(),
}));

import { useInsights } from "./useInsights";

const RANGE: DateRangeObject = {
  startDate: "2026-01-01",
  endDate: "2026-01-31",
  label: "custom",
};

const CATEGORY_EXPENSE = [
  { category: "Food", total_amount: 400 },
  { category: "Rent", total_amount: 200 },
];
const CATEGORY_INCOME = [{ category: "Salary", total_amount: 9_000 }];
const CATEGORY_DONATION = [{ category: "Charity", total_amount: 100 }];

const BREAKDOWNS = {
  payment_methods: [{ payment_method: "cash", total_amount: 50 }],
  recurring_vs_onetime: [
    { is_recurring: true, total_amount: 300, tx_count: 2 },
    { is_recurring: false, total_amount: 700, tx_count: 5 },
  ],
  recipients: [
    {
      recipient: "Org A",
      total_amount: 120,
      last_description: "monthly",
    },
  ],
};

const RECURRING = [
  {
    id: "rec-1",
    description: "Rent",
    amount: 2000,
    status: "active",
  },
];

const HEATMAP = [
  { tx_date: "2026-01-10", tx_count: 3, total_amount: 150 },
];

function mockHappyPath() {
  fetchCategoryBreakdown.mockImplementation(
    async (
      _start: string,
      _end: string,
      type: "expense" | "income" | "donation",
    ) => {
      if (type === "expense") return CATEGORY_EXPENSE;
      if (type === "income") return CATEGORY_INCOME;
      return CATEGORY_DONATION;
    },
  );
  fetchActiveRecurring.mockResolvedValue(RECURRING);
  fetchAnalyticsBreakdowns.mockResolvedValue(BREAKDOWNS);
  fetchDailyHeatmap.mockResolvedValue(HEATMAP);
}

describe("useInsights", () => {
  beforeEach(() => {
    lastDbFetchTimestamp = 1_700_000_000_000;
    fetchCategoryBreakdown.mockReset();
    fetchActiveRecurring.mockReset();
    fetchAnalyticsBreakdowns.mockReset();
    fetchDailyHeatmap.mockReset();
    getCurrentLocalDate.mockReset();
    getCurrentLocalDate.mockReturnValue("2026-03-15");
    loggerError.mockReset();
  });

  it("does not fetch while platform is loading or undefined", () => {
    const { rerender } = renderHook(
      ({ platform }: { platform: Platform | undefined }) =>
        useInsights(RANGE, platform),
      { initialProps: { platform: undefined as Platform | undefined } },
    );

    expect(fetchCategoryBreakdown).not.toHaveBeenCalled();
    expect(fetchActiveRecurring).not.toHaveBeenCalled();
    expect(fetchAnalyticsBreakdowns).not.toHaveBeenCalled();
    expect(fetchDailyHeatmap).not.toHaveBeenCalled();

    rerender({ platform: "loading" });
    expect(fetchCategoryBreakdown).not.toHaveBeenCalled();
  });

  it("does not fetch when the date range is incomplete", () => {
    renderHook(() =>
      useInsights(
        { startDate: "", endDate: "2026-01-31" },
        "web",
      ),
    );

    expect(fetchCategoryBreakdown).not.toHaveBeenCalled();
    expect(fetchAnalyticsBreakdowns).not.toHaveBeenCalled();
  });

  it("loads category, recurring, breakdowns, tops, and heatmap on web", async () => {
    mockHappyPath();

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() => expect(result.current.isLoadingCategory).toBe(false));
    await waitFor(() => expect(result.current.isLoadingRecurring).toBe(false));
    await waitFor(() =>
      expect(result.current.isLoadingPaymentMethod).toBe(false),
    );
    await waitFor(() => expect(result.current.isLoadingHeatmap).toBe(false));

    expect(fetchCategoryBreakdown).toHaveBeenCalledWith(
      "2026-01-01",
      "2026-01-31",
      "expense",
    );
    expect(fetchCategoryBreakdown).toHaveBeenCalledWith(
      "2026-01-01",
      "2026-01-31",
      "income",
    );
    expect(fetchAnalyticsBreakdowns).toHaveBeenCalledWith(
      "2026-01-01",
      "2026-01-31",
    );
    expect(fetchActiveRecurring).toHaveBeenCalledTimes(1);
    expect(fetchDailyHeatmap).toHaveBeenCalledWith(
      ALL_TIME_START_DATE,
      "2026-03-15",
      "all",
    );

    expect(result.current.categoryType).toBe("expense");
    expect(result.current.categoryData).toEqual(CATEGORY_EXPENSE);
    expect(result.current.expenseCategoryTop).toEqual(CATEGORY_EXPENSE[0]);
    expect(result.current.incomeCategoryTop).toEqual(CATEGORY_INCOME[0]);
    expect(result.current.activeRecurring).toEqual(RECURRING);
    expect(result.current.paymentMethodData).toEqual(
      BREAKDOWNS.payment_methods,
    );
    expect(result.current.recurringVsOnetimeData).toEqual(
      BREAKDOWNS.recurring_vs_onetime,
    );
    expect(result.current.recipientsData).toEqual(BREAKDOWNS.recipients);
    expect(result.current.heatmapData).toEqual(HEATMAP);
    expect(result.current.heatmapTypeGroup).toBe("all");
    expect(result.current.categoryError).toBeNull();
    expect(result.current.recurringError).toBeNull();
    expect(result.current.paymentMethodError).toBeNull();
    expect(result.current.heatmapError).toBeNull();
  });

  it("also loads on desktop platform", async () => {
    mockHappyPath();

    const { result } = renderHook(() => useInsights(RANGE, "desktop"));

    await waitFor(() => expect(result.current.isLoadingCategory).toBe(false));
    expect(fetchAnalyticsBreakdowns).toHaveBeenCalled();
    expect(result.current.categoryData).toEqual(CATEGORY_EXPENSE);
  });

  it("refetches category data when categoryType changes", async () => {
    mockHappyPath();

    const { result } = renderHook(() => useInsights(RANGE, "web"));
    await waitFor(() => expect(result.current.isLoadingCategory).toBe(false));

    const callsBefore = fetchCategoryBreakdown.mock.calls.length;

    await act(async () => {
      result.current.setCategoryType("donation");
    });

    await waitFor(() => expect(result.current.categoryType).toBe("donation"));
    await waitFor(() =>
      expect(fetchCategoryBreakdown).toHaveBeenCalledWith(
        "2026-01-01",
        "2026-01-31",
        "donation",
      ),
    );
    await waitFor(() => expect(result.current.categoryData).toEqual(CATEGORY_DONATION));
    expect(fetchCategoryBreakdown.mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it("refetches heatmap with the selected type group and all-time window", async () => {
    mockHappyPath();

    const { result } = renderHook(() => useInsights(RANGE, "web"));
    await waitFor(() => expect(result.current.isLoadingHeatmap).toBe(false));

    await act(async () => {
      result.current.setHeatmapTypeGroup("donation");
    });

    await waitFor(() =>
      expect(result.current.heatmapTypeGroup).toBe("donation"),
    );
    await waitFor(() =>
      expect(fetchDailyHeatmap).toHaveBeenCalledWith(
        ALL_TIME_START_DATE,
        "2026-03-15",
        "donation",
      ),
    );
  });

  it("refetches range-dependent streams when the date range changes", async () => {
    mockHappyPath();

    const { rerender } = renderHook(
      ({ range }: { range: DateRangeObject }) => useInsights(range, "web"),
      { initialProps: { range: RANGE } },
    );

    await waitFor(() =>
      expect(fetchAnalyticsBreakdowns).toHaveBeenCalledTimes(1),
    );

    rerender({
      range: {
        startDate: "2026-02-01",
        endDate: "2026-02-28",
        label: "custom",
      },
    });

    await waitFor(() =>
      expect(fetchAnalyticsBreakdowns).toHaveBeenCalledWith(
        "2026-02-01",
        "2026-02-28",
      ),
    );
  });

  it("exposes loading flags while insights are in flight", async () => {
    fetchCategoryBreakdown.mockReturnValue(new Promise(() => undefined));
    fetchActiveRecurring.mockReturnValue(new Promise(() => undefined));
    fetchAnalyticsBreakdowns.mockReturnValue(new Promise(() => undefined));
    fetchDailyHeatmap.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() => expect(result.current.isLoadingCategory).toBe(true));
    expect(result.current.isLoadingRecurring).toBe(true);
    expect(result.current.isLoadingPaymentMethod).toBe(true);
    expect(result.current.isLoadingRecurringRatio).toBe(true);
    expect(result.current.isLoadingRecipients).toBe(true);
    expect(result.current.isLoadingHeatmap).toBe(true);
  });

  it("sets categoryError when category fetch fails", async () => {
    fetchCategoryBreakdown.mockRejectedValue(new Error("category boom"));
    fetchActiveRecurring.mockResolvedValue([]);
    fetchAnalyticsBreakdowns.mockResolvedValue({
      payment_methods: [],
      recurring_vs_onetime: [],
      recipients: [],
    });
    fetchDailyHeatmap.mockResolvedValue([]);

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() => expect(result.current.isLoadingCategory).toBe(false));
    expect(result.current.categoryError).toBe("category boom");
    expect(loggerError).toHaveBeenCalled();
  });

  it("sets recurringError when active recurring fetch fails", async () => {
    mockHappyPath();
    fetchActiveRecurring.mockRejectedValue(new Error("recurring boom"));

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() => expect(result.current.isLoadingRecurring).toBe(false));
    expect(result.current.recurringError).toBe("recurring boom");
    expect(loggerError).toHaveBeenCalled();
  });

  it("sets breakdown errors when analytics breakdowns reject", async () => {
    fetchCategoryBreakdown.mockResolvedValue([]);
    fetchActiveRecurring.mockResolvedValue([]);
    fetchAnalyticsBreakdowns.mockRejectedValue(new Error("breakdowns boom"));
    fetchDailyHeatmap.mockResolvedValue([]);

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() =>
      expect(result.current.isLoadingPaymentMethod).toBe(false),
    );

    expect(result.current.paymentMethodError).toBe("breakdowns boom");
    expect(result.current.recurringRatioError).toBe("breakdowns boom");
    expect(result.current.recipientsError).toBe("breakdowns boom");
    expect(loggerError).toHaveBeenCalled();
  });

  it("sets heatmapError when heatmap fetch fails", async () => {
    mockHappyPath();
    fetchDailyHeatmap.mockRejectedValue(new Error("heatmap boom"));

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() => expect(result.current.isLoadingHeatmap).toBe(false));
    expect(result.current.heatmapError).toBe("heatmap boom");
    expect(loggerError).toHaveBeenCalled();
  });

  it("clears top categories while a new breakdown fetch is in flight", async () => {
    mockHappyPath();

    const { result, rerender } = renderHook(
      ({ range }: { range: DateRangeObject }) => useInsights(range, "web"),
      { initialProps: { range: RANGE } },
    );

    await waitFor(() =>
      expect(result.current.expenseCategoryTop).toEqual(CATEGORY_EXPENSE[0]),
    );

    let resolveBreakdowns!: (value: typeof BREAKDOWNS) => void;
    fetchAnalyticsBreakdowns.mockReturnValue(
      new Promise((resolve) => {
        resolveBreakdowns = resolve;
      }),
    );
    fetchCategoryBreakdown.mockReturnValue(new Promise(() => undefined));

    rerender({
      range: {
        startDate: "2026-03-01",
        endDate: "2026-03-31",
        label: "custom",
      },
    });

    await waitFor(() => expect(result.current.expenseCategoryTop).toBeNull());
    expect(result.current.incomeCategoryTop).toBeNull();
    expect(result.current.isLoadingPaymentMethod).toBe(true);

    await act(async () => {
      resolveBreakdowns(BREAKDOWNS);
    });
  });

  it("uses null tops when category breakdown arrays are empty", async () => {
    fetchCategoryBreakdown.mockResolvedValue([]);
    fetchActiveRecurring.mockResolvedValue([]);
    fetchAnalyticsBreakdowns.mockResolvedValue({
      payment_methods: [],
      recurring_vs_onetime: [],
      recipients: [],
    });
    fetchDailyHeatmap.mockResolvedValue([]);

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() =>
      expect(result.current.isLoadingPaymentMethod).toBe(false),
    );

    expect(result.current.expenseCategoryTop).toBeNull();
    expect(result.current.incomeCategoryTop).toBeNull();
    expect(result.current.categoryData).toEqual([]);
    expect(result.current.paymentMethodData).toEqual([]);
    expect(result.current.activeRecurring).toEqual([]);
    expect(result.current.heatmapData).toEqual([]);
  });

  it("ignores a stale breakdowns response after unmount", async () => {
    let resolveBreakdowns!: (value: typeof BREAKDOWNS) => void;
    fetchCategoryBreakdown.mockResolvedValue([]);
    fetchActiveRecurring.mockResolvedValue([]);
    fetchAnalyticsBreakdowns.mockReturnValue(
      new Promise((resolve) => {
        resolveBreakdowns = resolve;
      }),
    );
    fetchDailyHeatmap.mockResolvedValue([]);

    const { result, unmount } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() =>
      expect(result.current.isLoadingPaymentMethod).toBe(true),
    );
    unmount();

    await act(async () => {
      resolveBreakdowns(BREAKDOWNS);
    });

    // Unmounted hook keeps the last observed in-flight loading state; the
    // cancelled path must not flip loading off or apply fulfilled data.
    expect(result.current.isLoadingPaymentMethod).toBe(true);
    expect(result.current.paymentMethodData).toEqual([]);
  });

  it("stringifies non-Error category rejections", async () => {
    fetchCategoryBreakdown.mockRejectedValue("category-plain");
    fetchActiveRecurring.mockResolvedValue([]);
    fetchAnalyticsBreakdowns.mockResolvedValue({
      payment_methods: [],
      recurring_vs_onetime: [],
      recipients: [],
    });
    fetchDailyHeatmap.mockResolvedValue([]);

    const { result } = renderHook(() => useInsights(RANGE, "web"));

    await waitFor(() => expect(result.current.isLoadingCategory).toBe(false));
    expect(result.current.categoryError).toBe("category-plain");
  });
});
