import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchReport, fetchReportRows } from "./report.service";
import { accumulateTitheBalance as balance } from "@/lib/analytics/maaser-year-summary";
import type { Transaction } from "@/types/transaction";
const mocks = vi.hoisted(() => ({
  platform: vi.fn(),
  from: vi.fn(),
  desktop: vi.fn(),
  asOf: vi.fn(),
}));
vi.mock("@/lib/platformManager", () => ({ getPlatform: mocks.platform }));
vi.mock("@/lib/supabaseClient", () => ({ supabase: { from: mocks.from } }));
vi.mock("./analytics.service", () => ({
  fetchServerTitheBalanceAsOf: mocks.asOf,
}));
vi.mock("./insights.service", () => ({ fetchActiveRecurring: vi.fn() }));
vi.mock("@/lib/tableTransactions/desktop-filtered-transactions-invoke", () => ({
  invokeDesktopFilteredTransactionsAllPages: mocks.desktop,
  invokeDesktopFilteredTransactions: vi.fn(),
}));
const period = { startDate: "2026-12-01", endDate: "2026-12-27" };
const rows = Array.from(
  { length: 501 },
  (_, i) =>
    ({
      date: period.startDate,
      amount: 1,
      type: "non_tithe_donation",
      currency: "ILS",
      id: String(i),
      source_recurring_id: "ended",
    }) as Transaction,
);
function query(source: Transaction[]) {
  return {
    select: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    limit: vi.fn(() => ({
      abortSignal: async () => ({
        data: [] as { currency: string }[],
        error: null,
      }),
    })),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    lte: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn((start: number, end: number) => ({
      abortSignal: async () => ({
        count: source.length,
        data: source.slice(start, end + 1),
        error: null,
      }),
    })),
  };
}
describe("report data boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.platform.mockReturnValue("web");
    mocks.asOf.mockResolvedValue(balance([]));
  });
  it("shares a calculation across paged web and local rows, without a cloud user on desktop", async () => {
    const signal = new AbortController().signal;
    const builder = query(rows);
    mocks.from.mockReturnValue(builder);
    const web = await fetchReport(period, null, "owner", "ILS", signal);
    expect(builder.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(builder.range.mock.calls).toEqual([
      [0, 499],
      [500, 999],
    ]);
    expect(web.report.current.donations).toBe(501);
    expect(web.report.credited).toHaveLength(0);
    mocks.platform.mockReturnValue("desktop");
    mocks.desktop.mockResolvedValue(rows);
    const desktop = await fetchReport(period, null, null, "ILS", signal);
    expect(desktop).toEqual(web);
    expect(mocks.desktop).toHaveBeenCalledWith({
      filters: { dateFrom: period.startDate, dateTo: period.endDate },
    });
    expect(mocks.from).toHaveBeenCalledTimes(3);
  });
  it("guards currencies in the opening balance even outside the comparison", async () => {
    const builder = query(rows);
    builder.limit.mockReturnValue({
      abortSignal: async () => ({ data: [{ currency: "USD" }], error: null }),
    });
    mocks.from.mockReturnValue(builder);
    expect(
      (
        await fetchReport(
          period,
          null,
          "owner",
          "ILS",
          new AbortController().signal,
        )
      ).mixed,
    ).toBe(true);
  });
  it("rejects overlapping pages, missing users and cancelled requests", async () => {
    mocks.from.mockReturnValue(query([...rows, rows[0]]));
    const controller = new AbortController();
    await expect(
      fetchReportRows(period, "owner", controller.signal),
    ).rejects.toThrow("Changed");
    await expect(
      fetchReportRows(period, null, controller.signal),
    ).rejects.toThrow("context");
    controller.abort();
    await expect(
      fetchReportRows(period, "owner", controller.signal),
    ).rejects.toThrow();
  });
  it("does not reinterpret the original currency of a converted transaction", async () => {
    mocks.from.mockReturnValue(
      query([{ ...rows[0], original_currency: "USD", original_amount: 10 }]),
    );
    expect(
      (
        await fetchReport(
          period,
          null,
          "owner",
          "ILS",
          new AbortController().signal,
        )
      ).mixed,
    ).toBe(false);
    expect(
      (
        await fetchReport(
          period,
          null,
          "owner",
          "USD",
          new AbortController().signal,
        )
      ).mixed,
    ).toBe(true);
    mocks.asOf.mockResolvedValue(null);
    await expect(
      fetchReport(period, null, "owner", "ILS", new AbortController().signal),
    ).rejects.toThrow("Missing balance");
  });
});
