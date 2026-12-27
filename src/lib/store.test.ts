// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MonthlyDataPoint } from "./data-layer/chart.service";
import type { ServerDonationData } from "./data-layer/stats.service";
import {
  normalizeReminderCalendarType,
  useDonationStore,
  type Settings,
} from "./store";

vi.mock("./logger", () => ({
  logger: {
    log: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));

const STORE_KEY = "Ten10-donation-store";

function chartPoint(
  cacheKey: string,
  overrides: Partial<MonthlyDataPoint> = {},
): MonthlyDataPoint {
  return {
    period_index: 1,
    period_start: "2026-01-01",
    period_end: "2026-02-01",
    period_key: "2026-01",
    cache_key: cacheKey,
    income: 100,
    expenses: 20,
    donations: 10,
    ...overrides,
  };
}

function defaultSettings(): Settings {
  return {
    theme: "system",
    language: "he",
    defaultCurrency: "ILS",
    notifications: true,
    autoCalcChomesh: false,
    trackChomeshSeparately: false,
    recurringDonations: true,
    minMaaserPercentage: 10,
    reminderEnabled: false,
    reminderDayOfMonth: 10,
    reminderCalendarType: "gregorian",
    termsAcceptedVersion: null,
    mailingListConsent: false,
    lastSeenVersion: null,
    autoLockTimeoutMinutes: 10,
    calendarType: "gregorian",
    showSecondaryDate: false,
  };
}

function resetStore() {
  localStorage.clear();
  useDonationStore.setState({
    serverCalculatedTitheBalance: null,
    serverCalculatedMaaserBalance: null,
    serverCalculatedChomeshBalance: null,
    settings: defaultSettings(),
    lastDbFetchTimestamp: null,
    _hasHydrated: false,
    serverCalculatedTotalIncome: null,
    serverCalculatedChomeshAmount: null,
    serverCalculatedTotalExpenses: null,
    serverCalculatedTotalDonations: null,
    serverCalculatedDonationsData: null,
    serverMonthlyChartData: [],
    currentChartEndDate: null,
    isLoadingServerMonthlyChartData: false,
    serverMonthlyChartDataError: null,
    canLoadMoreChartData: true,
  });
}

describe("useDonationStore", () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe("initial state", () => {
    it("exposes default settings and null/empty server fields", () => {
      const state = useDonationStore.getState();

      expect(state.settings).toEqual(defaultSettings());
      expect(state.serverCalculatedTitheBalance).toBeNull();
      expect(state.serverCalculatedMaaserBalance).toBeNull();
      expect(state.serverCalculatedChomeshBalance).toBeNull();
      expect(state.lastDbFetchTimestamp).toBeNull();
      expect(state._hasHydrated).toBe(false);
      expect(state.serverCalculatedTotalIncome).toBeNull();
      expect(state.serverCalculatedChomeshAmount).toBeNull();
      expect(state.serverCalculatedTotalExpenses).toBeNull();
      expect(state.serverCalculatedTotalDonations).toBeNull();
      expect(state.serverCalculatedDonationsData).toBeNull();
      expect(state.serverMonthlyChartData).toEqual([]);
      expect(state.currentChartEndDate).toBeNull();
      expect(state.isLoadingServerMonthlyChartData).toBe(false);
      expect(state.serverMonthlyChartDataError).toBeNull();
      expect(state.canLoadMoreChartData).toBe(true);
    });
  });

  describe("settings updates", () => {
    it("merges partial settings without clearing unrelated chart cache", () => {
      useDonationStore.setState({
        serverMonthlyChartData: [chartPoint("gregorian:2026-01")],
        currentChartEndDate: "2026-01-01",
        serverMonthlyChartDataError: "stale",
        canLoadMoreChartData: false,
      });

      useDonationStore.getState().updateSettings({
        theme: "dark",
        language: "en",
        notifications: false,
      });

      expect(useDonationStore.getState().settings).toMatchObject({
        theme: "dark",
        language: "en",
        notifications: false,
        calendarType: "gregorian",
        defaultCurrency: "ILS",
      });
      expect(useDonationStore.getState().serverMonthlyChartData).toHaveLength(1);
      expect(useDonationStore.getState().currentChartEndDate).toBe("2026-01-01");
      expect(useDonationStore.getState().serverMonthlyChartDataError).toBe("stale");
      expect(useDonationStore.getState().canLoadMoreChartData).toBe(false);
    });

    it("resets calendar chart cache when calendarType changes", () => {
      useDonationStore.setState({
        serverMonthlyChartData: [chartPoint("gregorian:2026-01")],
        currentChartEndDate: "2026-01-01",
        serverMonthlyChartDataError: "boom",
        canLoadMoreChartData: false,
        lastDbFetchTimestamp: 1_700_000_000_000,
      });

      useDonationStore.getState().updateSettings({ calendarType: "hebrew" });

      expect(useDonationStore.getState()).toMatchObject({
        settings: { calendarType: "hebrew" },
        serverMonthlyChartData: [],
        currentChartEndDate: null,
        serverMonthlyChartDataError: null,
        canLoadMoreChartData: true,
        lastDbFetchTimestamp: 1_700_000_000_000,
      });
    });

    it("does not reset chart cache when calendarType is set to the same value", () => {
      useDonationStore.setState({
        serverMonthlyChartData: [chartPoint("gregorian:2026-01")],
        currentChartEndDate: "2026-01-01",
        canLoadMoreChartData: false,
      });

      useDonationStore.getState().updateSettings({ calendarType: "gregorian" });

      expect(useDonationStore.getState().serverMonthlyChartData).toHaveLength(1);
      expect(useDonationStore.getState().currentChartEndDate).toBe("2026-01-01");
      expect(useDonationStore.getState().canLoadMoreChartData).toBe(false);
    });
  });

  describe("server balance and totals setters", () => {
    it("updates each server-calculated field independently", () => {
      const donations: ServerDonationData = {
        total_donations_amount: 250,
        non_tithe_donation_amount: 40,
      };

      const {
        setServerCalculatedTitheBalance,
        setServerCalculatedMaaserBalance,
        setServerCalculatedChomeshBalance,
        setServerCalculatedTotalIncome,
        setServerCalculatedChomeshAmount,
        setServerCalculatedTotalExpenses,
        setServerCalculatedTotalDonations,
        setServerCalculatedDonationsData,
        setLastDbFetchTimestamp,
        setHasHydrated,
        setCurrentChartEndDate,
        setIsLoadingServerMonthlyChartData,
        setServerMonthlyChartDataError,
        setCanLoadMoreChartData,
      } = useDonationStore.getState();

      setServerCalculatedTitheBalance(11);
      setServerCalculatedMaaserBalance(22);
      setServerCalculatedChomeshBalance(33);
      setServerCalculatedTotalIncome(1000);
      setServerCalculatedChomeshAmount(50);
      setServerCalculatedTotalExpenses(200);
      setServerCalculatedTotalDonations(300);
      setServerCalculatedDonationsData(donations);
      setLastDbFetchTimestamp(42);
      setHasHydrated(true);
      setCurrentChartEndDate("2026-06-01");
      setIsLoadingServerMonthlyChartData(true);
      setServerMonthlyChartDataError("network");
      setCanLoadMoreChartData(false);

      expect(useDonationStore.getState()).toMatchObject({
        serverCalculatedTitheBalance: 11,
        serverCalculatedMaaserBalance: 22,
        serverCalculatedChomeshBalance: 33,
        serverCalculatedTotalIncome: 1000,
        serverCalculatedChomeshAmount: 50,
        serverCalculatedTotalExpenses: 200,
        serverCalculatedTotalDonations: 300,
        serverCalculatedDonationsData: donations,
        lastDbFetchTimestamp: 42,
        _hasHydrated: true,
        currentChartEndDate: "2026-06-01",
        isLoadingServerMonthlyChartData: true,
        serverMonthlyChartDataError: "network",
        canLoadMoreChartData: false,
      });
    });

    it("accepts null resets for nullable server fields", () => {
      useDonationStore.setState({
        serverCalculatedTitheBalance: 9,
        serverCalculatedDonationsData: {
          total_donations_amount: 1,
          non_tithe_donation_amount: 0,
        },
        lastDbFetchTimestamp: 99,
        serverMonthlyChartDataError: "x",
        currentChartEndDate: "2026-01-01",
      });

      useDonationStore.getState().setServerCalculatedTitheBalance(null);
      useDonationStore.getState().setServerCalculatedDonationsData(null);
      useDonationStore.getState().setLastDbFetchTimestamp(null);
      useDonationStore.getState().setServerMonthlyChartDataError(null);
      useDonationStore.getState().setCurrentChartEndDate(null);

      expect(useDonationStore.getState()).toMatchObject({
        serverCalculatedTitheBalance: null,
        serverCalculatedDonationsData: null,
        lastDbFetchTimestamp: null,
        serverMonthlyChartDataError: null,
        currentChartEndDate: null,
      });
    });
  });

  describe("setServerMonthlyChartData", () => {
    it("overwrites chart data when prepend is false", () => {
      useDonationStore.setState({
        serverMonthlyChartData: [chartPoint("gregorian:2025-12")],
      });

      const next = [
        chartPoint("gregorian:2026-02", { period_key: "2026-02" }),
        chartPoint("gregorian:2026-01", { period_key: "2026-01" }),
      ];

      useDonationStore.getState().setServerMonthlyChartData(next, false);

      expect(useDonationStore.getState().serverMonthlyChartData).toEqual(next);
    });

    it("prepends only unique cache keys when prepend is true", () => {
      useDonationStore.setState({
        serverMonthlyChartData: [
          chartPoint("gregorian:2026-02", { income: 10 }),
        ],
      });

      useDonationStore.getState().setServerMonthlyChartData(
        [
          chartPoint("gregorian:2026-02", { income: 999 }),
          chartPoint("gregorian:2026-01", { income: 50 }),
        ],
        true,
      );

      expect(
        useDonationStore
          .getState()
          .serverMonthlyChartData.map((item) => item.cache_key),
      ).toEqual(["gregorian:2026-01", "gregorian:2026-02"]);
      expect(useDonationStore.getState().serverMonthlyChartData[1]?.income).toBe(
        10,
      );
    });

    it("prepends an empty unique set without changing existing rows", () => {
      const existing = [chartPoint("gregorian:2026-01")];
      useDonationStore.setState({ serverMonthlyChartData: existing });

      useDonationStore
        .getState()
        .setServerMonthlyChartData([chartPoint("gregorian:2026-01")], true);

      expect(useDonationStore.getState().serverMonthlyChartData).toEqual(
        existing,
      );
    });

    it("allows overwrite to clear the chart with an empty array", () => {
      useDonationStore.setState({
        serverMonthlyChartData: [chartPoint("gregorian:2026-01")],
      });

      useDonationStore.getState().setServerMonthlyChartData([], false);

      expect(useDonationStore.getState().serverMonthlyChartData).toEqual([]);
    });
  });

  describe("persistence and rehydration", () => {
    it("persists only settings, hydration flag, and lastDbFetchTimestamp", () => {
      useDonationStore.getState().updateSettings({ theme: "dark" });
      useDonationStore.getState().setLastDbFetchTimestamp(123);
      useDonationStore.getState().setHasHydrated(true);
      useDonationStore.getState().setServerCalculatedTotalIncome(999);
      useDonationStore
        .getState()
        .setServerMonthlyChartData([chartPoint("gregorian:2026-01")], false);

      const raw = localStorage.getItem(STORE_KEY);
      expect(raw).toBeTruthy();

      const persisted = JSON.parse(raw!) as {
        state: Record<string, unknown>;
      };

      expect(Object.keys(persisted.state).sort()).toEqual([
        "_hasHydrated",
        "lastDbFetchTimestamp",
        "settings",
      ]);
      expect(persisted.state).toMatchObject({
        _hasHydrated: true,
        lastDbFetchTimestamp: 123,
        settings: { theme: "dark" },
      });
      expect(persisted.state).not.toHaveProperty("serverCalculatedTotalIncome");
      expect(persisted.state).not.toHaveProperty("serverMonthlyChartData");
    });

    it("rehydrates persisted settings and marks hydration complete", async () => {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          state: {
            settings: {
              ...defaultSettings(),
              theme: "light",
              language: "en",
              defaultCurrency: "USD",
            },
            _hasHydrated: false,
            lastDbFetchTimestamp: 55,
          },
          version: 0,
        }),
      );

      await useDonationStore.persist.rehydrate();

      expect(useDonationStore.getState()).toMatchObject({
        _hasHydrated: true,
        lastDbFetchTimestamp: 55,
        settings: {
          theme: "light",
          language: "en",
          defaultCurrency: "USD",
        },
      });
    });

    it("migrates missing reminder and consent fields during rehydration", async () => {
      const legacySettings = {
        theme: "dark",
        language: "he",
        defaultCurrency: "ILS",
        notifications: true,
        autoCalcChomesh: false,
        recurringDonations: true,
        calendarType: "gregorian",
        showSecondaryDate: false,
        maaserYearStart: "2020-01-01",
      };

      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          state: {
            settings: legacySettings,
            _hasHydrated: false,
            lastDbFetchTimestamp: null,
          },
          version: 0,
        }),
      );

      await useDonationStore.persist.rehydrate();

      const { settings, _hasHydrated } = useDonationStore.getState();

      expect(_hasHydrated).toBe(true);
      expect(settings).toMatchObject({
        reminderEnabled: false,
        reminderDayOfMonth: 10,
        reminderCalendarType: "gregorian",
        mailingListConsent: false,
        lastSeenVersion: null,
        autoLockTimeoutMinutes: 10,
        trackChomeshSeparately: false,
        calendarType: "gregorian",
        showSecondaryDate: false,
      });
      expect(settings).not.toHaveProperty("maaserYearStart");
    });

    it("normalizes invalid calendar values on rehydrate", async () => {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          state: {
            settings: {
              ...defaultSettings(),
              calendarType: "julian",
              showSecondaryDate: "yes",
              reminderCalendarType: "lunar",
            },
            _hasHydrated: false,
            lastDbFetchTimestamp: null,
          },
          version: 0,
        }),
      );

      await useDonationStore.persist.rehydrate();

      expect(useDonationStore.getState().settings).toMatchObject({
        calendarType: "gregorian",
        showSecondaryDate: false,
        reminderCalendarType: "gregorian",
      });
    });

    it("marks hydration complete when no persisted state exists", async () => {
      localStorage.removeItem(STORE_KEY);
      useDonationStore.setState({ _hasHydrated: false });

      await useDonationStore.persist.rehydrate();

      expect(useDonationStore.getState()._hasHydrated).toBe(true);
    });
  });
});

describe("normalizeReminderCalendarType", () => {
  it.each([
    [undefined, "gregorian"],
    [null, "gregorian"],
    ["", "gregorian"],
    ["julian", "gregorian"],
    ["gregorian", "gregorian"],
    ["hebrew", "hebrew"],
    [0, "gregorian"],
    [{}, "gregorian"],
  ])("maps %j to %s", (value, expected) => {
    expect(normalizeReminderCalendarType(value)).toBe(expected);
  });
});
