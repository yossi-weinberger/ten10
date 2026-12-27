import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction } from "@/types/transaction";

const {
  mockGetPlatform,
  mockInvoke,
  mockFetchExchangeRate,
  mockRefresh,
  mockGetCurrentLocalDate,
  mockAdvanceRecurringDate,
  mockNanoid,
  mockLogger,
  mockGetState,
} = vi.hoisted(() => ({
  mockGetPlatform: vi.fn(),
  mockInvoke: vi.fn(),
  mockFetchExchangeRate: vi.fn(),
  mockRefresh: vi.fn(),
  mockGetCurrentLocalDate: vi.fn(),
  mockAdvanceRecurringDate: vi.fn(),
  mockNanoid: vi.fn(),
  mockLogger: {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  mockGetState: vi.fn(),
}));

vi.mock("@/lib/platformManager", () => ({
  getPlatform: () => mockGetPlatform(),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));
vi.mock("./exchange-rate.service", () => ({
  ExchangeRateService: {
    fetchExchangeRate: (...args: unknown[]) => mockFetchExchangeRate(...args),
  },
}));
vi.mock("@/lib/store", () => ({
  useDonationStore: {
    getState: () => mockGetState(),
  },
}));
vi.mock("@/lib/logger", () => ({
  logger: mockLogger,
}));
vi.mock("nanoid", () => ({
  nanoid: (...args: unknown[]) => mockNanoid(...args),
}));
vi.mock("@/lib/utils/local-date", () => ({
  getCurrentLocalDate: (...args: unknown[]) => mockGetCurrentLocalDate(...args),
}));
vi.mock("@/lib/calendar", () => ({
  advanceRecurringDate: (...args: unknown[]) =>
    mockAdvanceRecurringDate(...args),
  getCalendarAdapter: () => ({
    fromIsoDate: (iso: string) => ({
      day: Number(iso.slice(-2)),
    }),
  }),
}));

import { RecurringTransactionsService } from "./recurring-transactions.service";

function dueRecurring(
  overrides: Partial<RecurringTransaction> = {},
): RecurringTransaction {
  return {
    id: "rec-1",
    user_id: "user-1",
    status: "active",
    start_date: "2026-01-01",
    next_due_date: "2026-03-01",
    updated_at: "version-0",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    day_of_month: 1,
    execution_count: 0,
    amount: 100,
    currency: "ILS",
    type: "expense",
    description: "Rent",
    category: "housing",
    is_chomesh: false,
    payment_method: "credit_card",
    ...overrides,
  };
}

function setDefaultCurrency(currency: string | undefined) {
  mockGetState.mockReturnValue({
    settings: { defaultCurrency: currency },
    setLastDbFetchTimestamp: mockRefresh,
  });
}

const saveCommand = "save_recurring_occurrence_handler";

function due(...definitions: RecurringTransaction[]) {
  mockInvoke.mockResolvedValueOnce(definitions);
}

function requestedTransactions() {
  return mockInvoke.mock.calls
    .filter(
      ([command, args]) => command === saveCommand && args.occurrence.action.insert,
    )
    .map(([, args]) => args.occurrence.action.insert);
}

beforeEach(() => {
  vi.resetAllMocks();
  mockGetPlatform.mockReturnValue("desktop");
  setDefaultCurrency("ILS");
  mockGetCurrentLocalDate.mockReturnValue("2026-03-15");
  mockNanoid.mockReturnValue("txn-1");
  mockAdvanceRecurringDate.mockImplementation((currentDate: string) => {
    if (currentDate === "2026-03-01") return "2026-04-01";
    if (currentDate === "2026-02-01") return "2026-03-01";
    if (currentDate === "2026-04-01") return "2026-05-01";
    return "2099-01-01";
  });
  mockInvoke.mockImplementation(async (command: string) => {
    if (command === "get_due_recurring_transactions_handler") {
      return [];
    }
    if (command === saveCommand) return "version-1";
    throw new Error(`Unexpected invoke: ${command}`);
  });
});

describe("RecurringTransactionsService.processDueTransactions", () => {
  it("no-ops on non-desktop platforms without invoking Tauri", async () => {
    mockGetPlatform.mockReturnValue("web");

    await RecurringTransactionsService.processDueTransactions();

    expect(mockInvoke).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("returns early when there are no due recurring definitions", async () => {
    await RecurringTransactionsService.processDueTransactions();

    expect(mockInvoke).toHaveBeenCalledWith(
      "get_due_recurring_transactions_handler",
      undefined,
    );
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockLogger.log).toHaveBeenCalledWith(
      "RecurringTransactionsService: No due recurring transactions.",
    );
  });

  it("aborts when default currency is missing", async () => {
    setDefaultCurrency(undefined);
    due(dueRecurring());

    await RecurringTransactionsService.processDueTransactions();

    expect(mockLogger.error).toHaveBeenCalledWith(
      "RecurringTransactionsService: Default currency not set in store. Aborting.",
    );
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it("creates a same-currency occurrence and advances next_due_date", async () => {
    due(dueRecurring({ payment_method: "  Cash  " }));

    await RecurringTransactionsService.processDueTransactions();

    expect(mockInvoke).toHaveBeenCalledTimes(2);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(requestedTransactions()).toEqual([
      expect.objectContaining({
        id: "txn-1",
        date: "2026-03-01",
        amount: 100,
        currency: "ILS",
        source_recurring_id: "rec-1",
        occurrence_number: 1,
        execution_count: 1,
        payment_method: "cash",
        original_amount: null,
        conversion_rate: null,
        rate_source: null,
      }),
    ]);
    expect(mockAdvanceRecurringDate).toHaveBeenCalledWith(
      "2026-03-01",
      expect.objectContaining({
        calendarType: "gregorian",
        frequency: "monthly",
        dayOfMonth: 1,
        yearlyNormalization: "constrain",
      }),
    );
    expect(mockInvoke).toHaveBeenCalledWith(saveCommand, {
      occurrence: {
        id: "rec-1",
        expected_updated_at: "version-0",
        due_date: "2026-03-01",
        occurrence_number: 1,
        next_due_date: "2026-04-01",
        status: "active",
        action: { insert: expect.any(Object) },
      },
    });
  });

  it("uses stored MANUAL conversion details without fetching a fresh rate", async () => {
    const rec = dueRecurring({
      amount: 370,
      currency: "ILS",
      original_amount: 100,
      original_currency: "USD",
      conversion_rate: 3.7,
      conversion_date: "2026-01-01",
      rate_source: "manual",
    });
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockFetchExchangeRate).not.toHaveBeenCalled();
    expect(requestedTransactions()).toEqual([
      expect.objectContaining({
        amount: 370,
        currency: "ILS",
        original_amount: 100,
        original_currency: "USD",
        conversion_rate: 3.7,
        conversion_date: "2026-01-01",
        rate_source: "manual",
      }),
    ]);
  });

  it("uses a fresh AUTO rate when available", async () => {
    const rec = dueRecurring({
      amount: 370,
      currency: "ILS",
      original_amount: 100,
      original_currency: "USD",
      conversion_rate: 3.7,
      conversion_date: "2026-01-01",
      rate_source: "auto",
    });
    mockFetchExchangeRate.mockResolvedValue(3.8);
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockFetchExchangeRate).toHaveBeenCalledWith("USD", "ILS");
    expect(requestedTransactions()).toEqual([
      expect.objectContaining({
        amount: 380,
        currency: "ILS",
        original_amount: 100,
        original_currency: "USD",
        conversion_rate: 3.8,
        conversion_date: "2026-03-15",
        rate_source: "auto",
      }),
    ]);
  });

  it("falls back to the stored AUTO rate when no fresh rate is available", async () => {
    const rec = dueRecurring({
      amount: 370,
      currency: "ILS",
      original_amount: 100,
      original_currency: "USD",
      conversion_rate: 3.7,
      conversion_date: "2026-01-01",
      rate_source: "auto",
    });
    mockFetchExchangeRate.mockResolvedValue(null);
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockLogger.warn).toHaveBeenCalled();
    expect(requestedTransactions()).toEqual([
      expect.objectContaining({
        amount: 370,
        currency: "ILS",
        conversion_rate: 3.7,
        conversion_date: "2026-01-01",
        rate_source: "auto",
      }),
    ]);
  });

  it("converts legacy foreign-currency definitions with a fetched rate", async () => {
    const rec = dueRecurring({
      amount: 50,
      currency: "USD",
      original_amount: null,
      original_currency: null,
      conversion_rate: null,
    });
    mockFetchExchangeRate.mockResolvedValue(3.5);
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockFetchExchangeRate).toHaveBeenCalledWith("USD", "ILS");
    expect(requestedTransactions()).toEqual([
      expect.objectContaining({
        amount: 175,
        currency: "ILS",
        original_amount: 50,
        original_currency: "USD",
        conversion_rate: 3.5,
        rate_source: "auto",
      }),
    ]);
  });

  it("skips creating a legacy occurrence when no rate is available but still advances", async () => {
    const rec = dueRecurring({
      amount: 50,
      currency: "USD",
      original_amount: null,
      original_currency: null,
      conversion_rate: null,
      total_occurrences: 2,
    });
    mockFetchExchangeRate.mockResolvedValue(null);
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(requestedTransactions()).toEqual([]);
    expect(mockLogger.error).toHaveBeenCalledWith(
      expect.stringContaining("Legacy transaction rec-1 with no rate available"),
    );
    expect(mockInvoke).toHaveBeenCalledWith(saveCommand, {
      occurrence: {
        id: "rec-1",
        expected_updated_at: "version-0",
        due_date: "2026-03-01",
        occurrence_number: 1,
        next_due_date: "2026-04-01",
        status: "active",
        action: "skip_missing_rate",
      },
    });
  });

  it("marks completed when total_occurrences is reached", async () => {
    const rec = dueRecurring({
      execution_count: 2,
      total_occurrences: 3,
    });
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(requestedTransactions()).toEqual([
      expect.objectContaining({ occurrence_number: 3 }),
    ]);
    expect(mockInvoke).toHaveBeenCalledWith(saveCommand, {
      occurrence: expect.objectContaining({
        occurrence_number: 3,
        next_due_date: "2026-04-01",
        status: "completed",
      }),
    });
  });

  it("stops catch-up without a final write when another writer changed the definition", async () => {
    due(dueRecurring({ next_due_date: "2026-02-01" }));
    mockInvoke.mockResolvedValueOnce(null);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockInvoke).toHaveBeenCalledTimes(2);
    expect(mockInvoke).toHaveBeenLastCalledWith(saveCommand, expect.any(Object));
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("catch-up processes multiple past due dates in one pass", async () => {
    const rec = dueRecurring({
      next_due_date: "2026-02-01",
      execution_count: 0,
    });
    let txnCounter = 0;
    mockNanoid.mockImplementation(() => {
      txnCounter += 1;
      return `txn-${txnCounter}`;
    });
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockInvoke).toHaveBeenCalledTimes(3);
    expect(requestedTransactions()).toEqual([
      expect.objectContaining({
        date: "2026-02-01",
        occurrence_number: 1,
      }),
      expect.objectContaining({
        date: "2026-03-01",
        occurrence_number: 2,
      }),
    ]);
    expect(mockInvoke).toHaveBeenLastCalledWith(saveCommand, {
      occurrence: expect.objectContaining({
        expected_updated_at: "version-1",
        occurrence_number: 2,
        next_due_date: "2026-04-01",
        status: "active",
      }),
    });
  });

  it("uses calendar day_of_month fallback when day_of_month is unset", async () => {
    const rec = dueRecurring({
      day_of_month: undefined,
      next_due_date: "2026-03-15",
    });
    mockAdvanceRecurringDate.mockReturnValue("2026-04-15");
    due(rec);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockAdvanceRecurringDate).toHaveBeenCalledWith(
      "2026-03-15",
      expect.objectContaining({ dayOfMonth: 15 }),
    );
  });

  it("isolates per-definition failures and continues the outer loop", async () => {
    const bad = dueRecurring({ id: "bad" });
    const good = dueRecurring({ id: "good", next_due_date: "2026-03-01" });
    due(bad, good);
    mockInvoke.mockRejectedValueOnce(new Error("save failed"));

    await RecurringTransactionsService.processDueTransactions();

    expect(mockLogger.error).toHaveBeenCalledWith(
      "RecurringTransactionsService: Error processing transaction bad:",
      expect.any(Error),
    );
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(requestedTransactions()[1]).toMatchObject({ source_recurring_id: "good" });
  });

  it("logs and swallows top-level invoke failures", async () => {
    mockInvoke.mockRejectedValue(new Error("tauri bridge down"));

    await expect(
      RecurringTransactionsService.processDueTransactions(),
    ).resolves.toBeUndefined();

    expect(mockLogger.error).toHaveBeenCalledWith(
      "RecurringTransactionsService: Error in processDueTransactions:",
      expect.any(Error),
    );
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("does not process paused definitions returned by the due query", async () => {
    const paused = dueRecurring({ status: "paused" });
    due(paused);

    await RecurringTransactionsService.processDueTransactions();

    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});
