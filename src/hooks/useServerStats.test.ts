// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/contexts/AuthContext";
import type { DateRangeObject } from "./useDateControls";
import type { Platform } from "@/contexts/PlatformContext";

const fetchAnalyticsRangeStats = vi.fn();
const fetchServerTitheBalance = vi.fn();
const loggerError = vi.fn();

type StoreSnapshot = {
  serverCalculatedTotalIncome: number | null;
  setServerCalculatedTotalIncome: (value: number | null) => void;
  serverCalculatedChomeshAmount: number | null;
  setServerCalculatedChomeshAmount: (value: number | null) => void;
  serverCalculatedTotalExpenses: number | null;
  setServerCalculatedTotalExpenses: (value: number | null) => void;
  serverCalculatedTotalDonations: number | null;
  setServerCalculatedTotalDonations: (value: number | null) => void;
  serverCalculatedDonationsData: {
    total_donations_amount: number;
    non_tithe_donation_amount: number;
  } | null;
  setServerCalculatedDonationsData: (
    value: {
      total_donations_amount: number;
      non_tithe_donation_amount: number;
    } | null,
  ) => void;
  serverCalculatedTitheBalance: number | null;
  setServerCalculatedTitheBalance: (value: number | null) => void;
  serverCalculatedMaaserBalance: number | null;
  setServerCalculatedMaaserBalance: (value: number | null) => void;
  serverCalculatedChomeshBalance: number | null;
  setServerCalculatedChomeshBalance: (value: number | null) => void;
  lastDbFetchTimestamp: number;
};

const storeState: StoreSnapshot = {
  serverCalculatedTotalIncome: null,
  setServerCalculatedTotalIncome: vi.fn((value: number | null) => {
    storeState.serverCalculatedTotalIncome = value;
  }),
  serverCalculatedChomeshAmount: null,
  setServerCalculatedChomeshAmount: vi.fn((value: number | null) => {
    storeState.serverCalculatedChomeshAmount = value;
  }),
  serverCalculatedTotalExpenses: null,
  setServerCalculatedTotalExpenses: vi.fn((value: number | null) => {
    storeState.serverCalculatedTotalExpenses = value;
  }),
  serverCalculatedTotalDonations: null,
  setServerCalculatedTotalDonations: vi.fn((value: number | null) => {
    storeState.serverCalculatedTotalDonations = value;
  }),
  serverCalculatedDonationsData: null,
  setServerCalculatedDonationsData: vi.fn(
    (
      value: {
        total_donations_amount: number;
        non_tithe_donation_amount: number;
      } | null,
    ) => {
      storeState.serverCalculatedDonationsData = value;
    },
  ),
  serverCalculatedTitheBalance: null,
  setServerCalculatedTitheBalance: vi.fn((value: number | null) => {
    storeState.serverCalculatedTitheBalance = value;
  }),
  serverCalculatedMaaserBalance: null,
  setServerCalculatedMaaserBalance: vi.fn((value: number | null) => {
    storeState.serverCalculatedMaaserBalance = value;
  }),
  serverCalculatedChomeshBalance: null,
  setServerCalculatedChomeshBalance: vi.fn((value: number | null) => {
    storeState.serverCalculatedChomeshBalance = value;
  }),
  lastDbFetchTimestamp: 1_700_000_000_000,
};

vi.mock("@/lib/data-layer", () => ({
  fetchAnalyticsRangeStats: (...args: unknown[]) =>
    fetchAnalyticsRangeStats(...args),
  fetchServerTitheBalance: (...args: unknown[]) =>
    fetchServerTitheBalance(...args),
}));

vi.mock("@/lib/store", () => ({
  useDonationStore: (selector: (state: StoreSnapshot) => unknown) =>
    selector(storeState),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    error: (...args: unknown[]) => loggerError(...args),
    log: vi.fn(),
    warn: vi.fn(),
  },
}));

import { useServerStats } from "./useServerStats";

const RANGE: DateRangeObject = {
  startDate: "2026-01-01",
  endDate: "2026-01-31",
  label: "custom",
};

const WEB_USER = { id: "user-web-1" } as User;

const RANGE_STATS = {
  total_income: 10_000,
  chomesh_amount: 2_000,
  total_expenses: 3_500,
  total_donations: 1_200,
  non_tithe_donation_amount: 150,
};

const TITHE_BALANCE = {
  total_balance: 880,
  maaser_balance: 700,
  chomesh_balance: 180,
};

function resetStoreValues() {
  storeState.serverCalculatedTotalIncome = null;
  storeState.serverCalculatedChomeshAmount = null;
  storeState.serverCalculatedTotalExpenses = null;
  storeState.serverCalculatedTotalDonations = null;
  storeState.serverCalculatedDonationsData = null;
  storeState.serverCalculatedTitheBalance = null;
  storeState.serverCalculatedMaaserBalance = null;
  storeState.serverCalculatedChomeshBalance = null;
  storeState.lastDbFetchTimestamp = 1_700_000_000_000;
}

function resetSetterMocks() {
  (
    storeState.setServerCalculatedTotalIncome as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedChomeshAmount as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedTotalExpenses as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedTotalDonations as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedDonationsData as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedTitheBalance as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedMaaserBalance as ReturnType<typeof vi.fn>
  ).mockClear();
  (
    storeState.setServerCalculatedChomeshBalance as ReturnType<typeof vi.fn>
  ).mockClear();
}

describe("useServerStats", () => {
  beforeEach(() => {
    resetStoreValues();
    resetSetterMocks();
    fetchAnalyticsRangeStats.mockReset();
    fetchServerTitheBalance.mockReset();
    loggerError.mockReset();
  });

  it("loads range stats and tithe balance for a web user", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(RANGE_STATS);
    fetchServerTitheBalance.mockResolvedValue(TITHE_BALANCE);

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(false));
    await waitFor(() =>
      expect(result.current.isLoadingServerTitheBalance).toBe(false),
    );

    expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
      "2026-01-01",
      "2026-01-31",
    );
    expect(fetchServerTitheBalance).toHaveBeenCalledWith("user-web-1");

    expect(result.current.serverTotalIncome).toBe(10_000);
    expect(result.current.serverChomeshAmount).toBe(2_000);
    expect(result.current.serverTotalExpenses).toBe(3_500);
    expect(result.current.serverTotalDonations).toBe(1_200);
    expect(result.current.serverCalculatedDonationsData).toEqual({
      total_donations_amount: 1_200,
      non_tithe_donation_amount: 150,
    });
    expect(result.current.serverTitheBalance).toBe(880);
    expect(result.current.serverMaaserBalance).toBe(700);
    expect(result.current.serverChomeshBalance).toBe(180);
    expect(result.current.serverIncomeError).toBeNull();
    expect(result.current.serverExpensesError).toBeNull();
    expect(result.current.serverDonationsError).toBeNull();
    expect(result.current.serverTitheBalanceError).toBeNull();
  });

  it("loads with a null user id on desktop", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(RANGE_STATS);
    fetchServerTitheBalance.mockResolvedValue(TITHE_BALANCE);

    const { result } = renderHook(() =>
      useServerStats(RANGE, null, "desktop"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(false));
    await waitFor(() =>
      expect(result.current.isLoadingServerTitheBalance).toBe(false),
    );

    expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
      "2026-01-01",
      "2026-01-31",
    );
    expect(fetchServerTitheBalance).toHaveBeenCalledWith(null);
    expect(result.current.serverTotalIncome).toBe(10_000);
    expect(result.current.serverTitheBalance).toBe(880);
  });

  it("clears range and tithe stats without fetching when web has no user", async () => {
    storeState.serverCalculatedTotalIncome = 99;
    storeState.serverCalculatedTitheBalance = 55;

    const { result } = renderHook(() =>
      useServerStats(RANGE, null, "web"),
    );

    await waitFor(() => {
      expect(storeState.setServerCalculatedTotalIncome).toHaveBeenCalledWith(
        null,
      );
    });

    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
    expect(fetchServerTitheBalance).not.toHaveBeenCalled();
    expect(result.current.isLoadingServerIncome).toBe(false);
    expect(result.current.isLoadingServerExpenses).toBe(false);
    expect(result.current.isLoadingServerDonations).toBe(false);
    expect(result.current.isLoadingServerTitheBalance).toBe(false);
    expect(result.current.serverIncomeError).toBeNull();
    expect(result.current.serverTitheBalanceError).toBeNull();
    expect(storeState.setServerCalculatedTitheBalance).toHaveBeenCalledWith(
      null,
    );
    expect(storeState.setServerCalculatedMaaserBalance).toHaveBeenCalledWith(
      null,
    );
    expect(storeState.setServerCalculatedChomeshBalance).toHaveBeenCalledWith(
      null,
    );
  });

  it("exposes loading flags while range stats are in flight", async () => {
    let resolveStats!: (value: typeof RANGE_STATS) => void;
    fetchAnalyticsRangeStats.mockReturnValue(
      new Promise((resolve) => {
        resolveStats = resolve;
      }),
    );
    fetchServerTitheBalance.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(true));
    expect(result.current.isLoadingServerExpenses).toBe(true);
    expect(result.current.isLoadingServerDonations).toBe(true);
    expect(result.current.isLoadingServerTitheBalance).toBe(true);

    await act(async () => {
      resolveStats(RANGE_STATS);
    });

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(false));
  });

  it("sets a shared fetch error when range stats return null", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(null);
    fetchServerTitheBalance.mockResolvedValue(TITHE_BALANCE);

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(false));

    expect(result.current.serverIncomeError).toBe(
      "Failed to load analytics range stats.",
    );
    expect(result.current.serverExpensesError).toBe(
      "Failed to load analytics range stats.",
    );
    expect(result.current.serverDonationsError).toBe(
      "Failed to load analytics range stats.",
    );
    expect(storeState.setServerCalculatedTotalIncome).toHaveBeenCalledWith(
      null,
    );
    expect(storeState.setServerCalculatedDonationsData).toHaveBeenCalledWith(
      null,
    );
  });

  it("surfaces thrown range-stats errors and clears store values", async () => {
    fetchAnalyticsRangeStats.mockRejectedValue(new Error("range boom"));
    fetchServerTitheBalance.mockResolvedValue(TITHE_BALANCE);

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(false));

    expect(result.current.serverIncomeError).toBe("range boom");
    expect(result.current.serverExpensesError).toBe("range boom");
    expect(result.current.serverDonationsError).toBe("range boom");
    expect(loggerError).toHaveBeenCalled();
    expect(storeState.setServerCalculatedTotalIncome).toHaveBeenCalledWith(
      null,
    );
    expect(storeState.setServerCalculatedTotalExpenses).toHaveBeenCalledWith(
      null,
    );
  });

  it("stringifies non-Error range-stats rejections", async () => {
    fetchAnalyticsRangeStats.mockRejectedValue("plain-failure");
    fetchServerTitheBalance.mockResolvedValue(null);

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(false));
    expect(result.current.serverIncomeError).toBe("plain-failure");
  });

  it("clears tithe balances when tithe fetch returns null", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(RANGE_STATS);
    fetchServerTitheBalance.mockResolvedValue(null);

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() =>
      expect(result.current.isLoadingServerTitheBalance).toBe(false),
    );

    expect(storeState.setServerCalculatedTitheBalance).toHaveBeenCalledWith(
      null,
    );
    expect(storeState.setServerCalculatedMaaserBalance).toHaveBeenCalledWith(
      null,
    );
    expect(storeState.setServerCalculatedChomeshBalance).toHaveBeenCalledWith(
      null,
    );
    expect(result.current.serverTitheBalanceError).toBeNull();
  });

  it("surfaces tithe balance fetch errors", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(RANGE_STATS);
    fetchServerTitheBalance.mockRejectedValue(new Error("tithe boom"));

    const { result } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() =>
      expect(result.current.isLoadingServerTitheBalance).toBe(false),
    );

    expect(result.current.serverTitheBalanceError).toBe("tithe boom");
    expect(loggerError).toHaveBeenCalled();
    expect(storeState.setServerCalculatedTitheBalance).toHaveBeenCalledWith(
      null,
    );
  });

  it("does not fetch range stats when the date range is incomplete", async () => {
    fetchServerTitheBalance.mockResolvedValue(TITHE_BALANCE);
    const incomplete: DateRangeObject = {
      startDate: "",
      endDate: "2026-01-31",
    };

    renderHook(() => useServerStats(incomplete, WEB_USER, "web"));

    await waitFor(() =>
      expect(fetchServerTitheBalance).toHaveBeenCalledWith("user-web-1"),
    );
    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
  });

  it("refetches when the active date range changes", async () => {
    fetchAnalyticsRangeStats.mockResolvedValue(RANGE_STATS);
    fetchServerTitheBalance.mockResolvedValue(TITHE_BALANCE);

    const { rerender } = renderHook(
      ({ range, user, platform }: {
        range: DateRangeObject;
        user: User | null;
        platform: Platform | undefined;
      }) => useServerStats(range, user, platform),
      {
        initialProps: {
          range: RANGE,
          user: WEB_USER,
          platform: "web" as Platform,
        },
      },
    );

    await waitFor(() =>
      expect(fetchAnalyticsRangeStats).toHaveBeenCalledTimes(1),
    );

    rerender({
      range: {
        startDate: "2026-02-01",
        endDate: "2026-02-28",
        label: "custom",
      },
      user: WEB_USER,
      platform: "web",
    });

    await waitFor(() =>
      expect(fetchAnalyticsRangeStats).toHaveBeenCalledWith(
        "2026-02-01",
        "2026-02-28",
      ),
    );
    expect(fetchAnalyticsRangeStats).toHaveBeenCalledTimes(2);
  });

  it("ignores a stale range-stats response after unmount", async () => {
    let resolveStats!: (value: typeof RANGE_STATS) => void;
    fetchAnalyticsRangeStats.mockReturnValue(
      new Promise((resolve) => {
        resolveStats = resolve;
      }),
    );
    fetchServerTitheBalance.mockReturnValue(new Promise(() => undefined));

    const { result, unmount } = renderHook(() =>
      useServerStats(RANGE, WEB_USER, "web"),
    );

    await waitFor(() => expect(result.current.isLoadingServerIncome).toBe(true));
    unmount();
    resetSetterMocks();

    await act(async () => {
      resolveStats(RANGE_STATS);
    });

    expect(storeState.setServerCalculatedTotalIncome).not.toHaveBeenCalled();
    expect(storeState.setServerCalculatedTotalDonations).not.toHaveBeenCalled();
  });

  it("does not fetch when platform is undefined", () => {
    renderHook(() => useServerStats(RANGE, WEB_USER, undefined));

    expect(fetchAnalyticsRangeStats).not.toHaveBeenCalled();
    expect(fetchServerTitheBalance).not.toHaveBeenCalled();
  });
});
