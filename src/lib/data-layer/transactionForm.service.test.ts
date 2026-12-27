import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TransactionFormValues } from "@/lib/schemas";
import type { TransactionType } from "@/types/transaction";

const {
  addTransaction,
  createRecurringTransaction,
  clearCategoryCacheForType,
  clearPaymentMethodCache,
  trackProductEvent,
  notifyOnboardingTransactionCreated,
  loggerLog,
  nanoid,
} = vi.hoisted(() => ({
  addTransaction: vi.fn(),
  createRecurringTransaction: vi.fn(),
  clearCategoryCacheForType: vi.fn(),
  clearPaymentMethodCache: vi.fn(),
  trackProductEvent: vi.fn(),
  notifyOnboardingTransactionCreated: vi.fn(),
  loggerLog: vi.fn(),
  nanoid: vi.fn(() => "nano-tx-1"),
}));

vi.mock("nanoid", () => ({ nanoid }));
vi.mock("./transactions.service", () => ({ addTransaction }));
vi.mock("./recurringTransactions.service", () => ({
  createRecurringTransaction,
}));
vi.mock("./categories.service", () => ({ clearCategoryCacheForType }));
vi.mock("./paymentMethods.service", () => ({ clearPaymentMethodCache }));
vi.mock("@/lib/logger", () => ({
  logger: { log: loggerLog, error: vi.fn(), warn: vi.fn() },
}));
vi.mock("@/lib/analytics/productAnalytics", () => ({ trackProductEvent }));
vi.mock("@/lib/onboarding/transactionBridge", () => ({
  notifyOnboardingTransactionCreated,
}));

import {
  determineFinalType,
  handleTransactionSubmit,
  normalizeToBaseType,
} from "./transactionForm.service";

function baseValues(
  overrides: Partial<TransactionFormValues> = {},
): TransactionFormValues {
  return {
    amount: 100,
    currency: "ILS",
    date: "2026-06-15",
    description: "Salary",
    type: "income",
    category: "work",
    is_chomesh: false,
    recipient: null,
    payment_method: "credit_card",
    isExempt: false,
    isRecognized: false,
    isFromPersonalFunds: false,
    is_recurring: false,
    frequency: undefined,
    ...overrides,
  } as TransactionFormValues;
}

beforeEach(() => {
  vi.clearAllMocks();
  nanoid.mockReturnValue("nano-tx-1");
  addTransaction.mockResolvedValue(undefined);
  createRecurringTransaction.mockResolvedValue(undefined);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-06-15T12:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("normalizeToBaseType", () => {
  it.each([
    ["exempt-income", "income"],
    ["recognized-expense", "expense"],
    ["non_tithe_donation", "donation"],
    ["income", "income"],
    ["expense", "expense"],
    ["donation", "donation"],
  ] as const)("maps %s to %s", (input, expected) => {
    expect(normalizeToBaseType(input)).toBe(expected);
  });
});

describe("determineFinalType", () => {
  it("returns income unchanged when exempt is not checked", () => {
    expect(determineFinalType(baseValues({ type: "income", isExempt: false }))).toBe(
      "income",
    );
  });

  it("promotes income to exempt-income when isExempt is true", () => {
    expect(determineFinalType(baseValues({ type: "income", isExempt: true }))).toBe(
      "exempt-income",
    );
  });

  it("promotes expense to recognized-expense when isRecognized is true", () => {
    expect(
      determineFinalType(
        baseValues({ type: "expense", isRecognized: true, is_chomesh: false }),
      ),
    ).toBe("recognized-expense");
  });

  it("promotes expense to recognized-expense when is_chomesh is true", () => {
    expect(
      determineFinalType(
        baseValues({ type: "expense", isRecognized: false, is_chomesh: true }),
      ),
    ).toBe("recognized-expense");
  });

  it("keeps expense as expense when neither recognized nor chomesh is set", () => {
    expect(
      determineFinalType(
        baseValues({ type: "expense", isRecognized: false, is_chomesh: false }),
      ),
    ).toBe("expense");
  });

  it("promotes donation to non_tithe_donation when isFromPersonalFunds is true", () => {
    expect(
      determineFinalType(
        baseValues({ type: "donation", isFromPersonalFunds: true }),
      ),
    ).toBe("non_tithe_donation");
  });

  it("keeps donation as donation when personal funds is false", () => {
    expect(
      determineFinalType(
        baseValues({ type: "donation", isFromPersonalFunds: false }),
      ),
    ).toBe("donation");
  });

  it("re-applies checkbox logic after normalizing an existing derived type", () => {
    expect(
      determineFinalType(
        baseValues({
          type: "exempt-income" as TransactionType,
          isExempt: false,
        }),
      ),
    ).toBe("income");

    expect(
      determineFinalType(
        baseValues({
          type: "recognized-expense" as TransactionType,
          isRecognized: false,
          is_chomesh: false,
        }),
      ),
    ).toBe("expense");

    expect(
      determineFinalType(
        baseValues({
          type: "non_tithe_donation" as TransactionType,
          isFromPersonalFunds: true,
        }),
      ),
    ).toBe("non_tithe_donation");
  });

  it("ignores checkbox flags that belong to other base types", () => {
    expect(
      determineFinalType(
        baseValues({
          type: "income",
          isExempt: false,
          isRecognized: true,
          isFromPersonalFunds: true,
          is_chomesh: true,
        }),
      ),
    ).toBe("income");

    expect(
      determineFinalType(
        baseValues({
          type: "donation",
          isExempt: true,
          isRecognized: true,
          isFromPersonalFunds: false,
        }),
      ),
    ).toBe("donation");
  });
});

describe("handleTransactionSubmit", () => {
  it("creates a standard transaction with defaults, tracks analytics, and notifies onboarding", async () => {
    await handleTransactionSubmit(
      baseValues({
        description: undefined,
        category: undefined,
        recipient: undefined,
        payment_method: " Credit card ",
        original_amount: undefined,
        original_currency: undefined,
      }),
    );

    expect(addTransaction).toHaveBeenCalledTimes(1);
    expect(addTransaction).toHaveBeenCalledWith({
      id: "nano-tx-1",
      created_at: "2026-06-15T12:00:00.000Z",
      updated_at: "2026-06-15T12:00:00.000Z",
      date: "2026-06-15",
      amount: 100,
      currency: "ILS",
      description: null,
      type: "income",
      category: null,
      is_chomesh: false,
      recipient: null,
      payment_method: "credit_card",
      source_recurring_id: null,
      user_id: null,
      original_amount: null,
      original_currency: null,
      conversion_rate: null,
      conversion_date: null,
      rate_source: null,
    });
    expect(createRecurringTransaction).not.toHaveBeenCalled();
    expect(trackProductEvent).toHaveBeenCalledWith("transaction_created", {
      type: "income",
      currency: "ILS",
      has_category: false,
      is_chomesh: false,
      has_conversion: false,
    });
    expect(notifyOnboardingTransactionCreated).toHaveBeenCalledTimes(1);
    expect(clearCategoryCacheForType).not.toHaveBeenCalled();
    expect(clearPaymentMethodCache).toHaveBeenCalledTimes(1);
  });

  it("stores conversion fields and marks has_conversion when original_currency is set", async () => {
    await handleTransactionSubmit(
      baseValues({
        amount: 370,
        type: "expense",
        isRecognized: true,
        category: "housing",
        is_chomesh: true,
        payment_method: "cash",
        original_amount: 100,
        original_currency: "USD",
        conversion_rate: 3.7,
        conversion_date: "2026-06-15",
        rate_source: "manual",
      }),
    );

    expect(addTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "recognized-expense",
        category: "housing",
        is_chomesh: true,
        payment_method: "cash",
        original_amount: 100,
        original_currency: "USD",
        conversion_rate: 3.7,
        conversion_date: "2026-06-15",
        rate_source: "manual",
      }),
    );
    expect(trackProductEvent).toHaveBeenCalledWith("transaction_created", {
      type: "recognized-expense",
      currency: "ILS",
      has_category: true,
      is_chomesh: true,
      has_conversion: true,
    });
    expect(clearCategoryCacheForType).toHaveBeenCalledWith("recognized-expense");
    expect(clearPaymentMethodCache).toHaveBeenCalledTimes(1);
  });

  it("does not clear payment-method cache when payment_method normalizes to empty", async () => {
    await handleTransactionSubmit(
      baseValues({
        category: "food",
        payment_method: "   ",
      }),
    );

    expect(addTransaction.mock.calls[0][0].payment_method).toBeNull();
    expect(clearPaymentMethodCache).not.toHaveBeenCalled();
    expect(clearCategoryCacheForType).toHaveBeenCalledWith("income");
  });

  it("creates a recurring obligation, tracks the recurring event, and skips onboarding notify", async () => {
    await handleTransactionSubmit(
      baseValues({
        is_recurring: true,
        frequency: "monthly",
        type: "donation",
        isFromPersonalFunds: true,
        category: "kollel",
        recipient: "Kollel A",
        payment_method: "bank_transfer",
        recurring_calendar_type: "gregorian",
        recurring_day_of_month: 15,
        recurringTotalCount: 6,
      }),
    );

    expect(createRecurringTransaction).toHaveBeenCalledTimes(1);
    expect(addTransaction).not.toHaveBeenCalled();
    expect(notifyOnboardingTransactionCreated).not.toHaveBeenCalled();

    const definition = createRecurringTransaction.mock.calls[0][0];
    expect(definition).toMatchObject({
      start_date: "2026-06-15",
      frequency: "monthly",
      calendar_type: "gregorian",
      day_of_month: 15,
      total_occurrences: 6,
      amount: 100,
      currency: "ILS",
      type: "non_tithe_donation",
      category: "kollel",
      recipient: "Kollel A",
      payment_method: "bank_transfer",
    });
    expect(trackProductEvent).toHaveBeenCalledWith("recurring_obligation_created", {
      type: "non_tithe_donation",
      frequency: "monthly",
      currency: "ILS",
      has_category: true,
    });
    expect(clearCategoryCacheForType).toHaveBeenCalledWith("non_tithe_donation");
    expect(clearPaymentMethodCache).toHaveBeenCalledTimes(1);
  });

  it("propagates errors from addTransaction and skips cache clears and analytics side effects after failure", async () => {
    addTransaction.mockRejectedValueOnce(new Error("insert failed"));

    await expect(handleTransactionSubmit(baseValues())).rejects.toThrow(
      "insert failed",
    );

    expect(trackProductEvent).not.toHaveBeenCalled();
    expect(notifyOnboardingTransactionCreated).not.toHaveBeenCalled();
    expect(clearCategoryCacheForType).not.toHaveBeenCalled();
    expect(clearPaymentMethodCache).not.toHaveBeenCalled();
  });

  it("propagates errors from createRecurringTransaction before cache clears", async () => {
    createRecurringTransaction.mockRejectedValueOnce(new Error("recurring failed"));

    await expect(
      handleTransactionSubmit(
        baseValues({
          is_recurring: true,
          frequency: "weekly",
          category: "rent",
          payment_method: "cash",
        }),
      ),
    ).rejects.toThrow("recurring failed");

    expect(trackProductEvent).not.toHaveBeenCalled();
    expect(clearCategoryCacheForType).not.toHaveBeenCalled();
    expect(clearPaymentMethodCache).not.toHaveBeenCalled();
  });

  it("logs the received form values", async () => {
    const values = baseValues({ description: "logged" });
    await handleTransactionSubmit(values);
    expect(loggerLog).toHaveBeenCalledWith(
      "handleTransactionSubmit received values:",
      values,
    );
  });
});
