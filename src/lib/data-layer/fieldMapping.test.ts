import { describe, expect, it } from "vitest";
import {
  normalizeKeysToSnake,
  RECURRING_CAMEL_TO_SNAKE,
  RECURRING_KEYS_TO_DROP_ON_INSERT,
  TRANSACTION_CAMEL_TO_SNAKE,
  TRANSACTION_KEYS_TO_DROP_ON_INSERT,
} from "./fieldMapping";

describe("TRANSACTION_CAMEL_TO_SNAKE", () => {
  it("maps every known transaction camelCase field to snake_case", () => {
    expect(TRANSACTION_CAMEL_TO_SNAKE).toEqual({
      createdAt: "created_at",
      updatedAt: "updated_at",
      isChomesh: "is_chomesh",
      originalAmount: "original_amount",
      originalCurrency: "original_currency",
      conversionRate: "conversion_rate",
      conversionDate: "conversion_date",
      rateSource: "rate_source",
      paymentMethod: "payment_method",
      executionCount: "execution_count",
      totalOccurrences: "total_occurrences",
      recurringStatus: "recurring_status",
      recurringFrequency: "recurring_frequency",
      occurrenceNumber: "occurrence_number",
      recurringDayOfMonth: "recurring_day_of_month",
      recurringTotalCount: "recurring_total_count",
    });
  });
});

describe("RECURRING_CAMEL_TO_SNAKE", () => {
  it("maps every known recurring camelCase field to snake_case", () => {
    expect(RECURRING_CAMEL_TO_SNAKE).toEqual({
      createdAt: "created_at",
      updatedAt: "updated_at",
      startDate: "start_date",
      nextDueDate: "next_due_date",
      dayOfMonth: "day_of_month",
      totalOccurrences: "total_occurrences",
      executionCount: "execution_count",
      isChomesh: "is_chomesh",
      originalAmount: "original_amount",
      originalCurrency: "original_currency",
      conversionRate: "conversion_rate",
      conversionDate: "conversion_date",
      rateSource: "rate_source",
      calendarType: "calendar_type",
      anchorMonthCode: "anchor_month_code",
    });
  });
});

describe("insert drop lists", () => {
  it("lists transaction keys that must not be sent on insert", () => {
    expect(TRANSACTION_KEYS_TO_DROP_ON_INSERT).toEqual([
      "id",
      "recurring_info",
      "is_recurring",
      "isRecurring",
      "sourceRecurringId",
      "recurring_day_of_month",
      "recurring_total_count",
      "recurringDayOfMonth",
      "recurringTotalCount",
      "execution_count",
      "total_occurrences",
      "recurring_status",
      "recurring_frequency",
    ]);
  });

  it("drops only the auto-generated id from recurring inserts", () => {
    expect(RECURRING_KEYS_TO_DROP_ON_INSERT).toEqual(["id"]);
  });
});

describe("normalizeKeysToSnake", () => {
  it("renames camelCase keys and removes insert-only drop keys for a transaction row", () => {
    const result = normalizeKeysToSnake(
      {
        id: "legacy-id",
        amount: 42,
        createdAt: "2026-01-01T00:00:00.000Z",
        isChomesh: true,
        paymentMethod: "credit_card",
        originalAmount: 10,
        originalCurrency: "USD",
        conversionRate: 3.5,
        conversionDate: "2026-01-01",
        rateSource: "manual",
        recurring_info: { frequency: "monthly" },
        isRecurring: true,
        sourceRecurringId: "old-recurring",
        executionCount: 3,
        totalOccurrences: 12,
        description: "Tithe",
      },
      TRANSACTION_CAMEL_TO_SNAKE,
      TRANSACTION_KEYS_TO_DROP_ON_INSERT,
    );

    expect(result).toEqual({
      amount: 42,
      created_at: "2026-01-01T00:00:00.000Z",
      is_chomesh: true,
      payment_method: "credit_card",
      original_amount: 10,
      original_currency: "USD",
      conversion_rate: 3.5,
      conversion_date: "2026-01-01",
      rate_source: "manual",
      description: "Tithe",
    });
    expect(result).not.toHaveProperty("id");
    expect(result).not.toHaveProperty("createdAt");
    expect(result).not.toHaveProperty("paymentMethod");
    expect(result).not.toHaveProperty("execution_count");
    expect(result).not.toHaveProperty("executionCount");
  });

  it("renames recurring camelCase calendar fields and drops id", () => {
    const result = normalizeKeysToSnake(
      {
        id: "r1",
        startDate: "2026-10-28",
        nextDueDate: "2026-11-28",
        dayOfMonth: 28,
        calendarType: "hebrew",
        anchorMonthCode: "M02",
        amount: 100,
      },
      RECURRING_CAMEL_TO_SNAKE,
      RECURRING_KEYS_TO_DROP_ON_INSERT,
    );

    expect(result).toEqual({
      start_date: "2026-10-28",
      next_due_date: "2026-11-28",
      day_of_month: 28,
      calendar_type: "hebrew",
      anchor_month_code: "M02",
      amount: 100,
    });
  });

  it("leaves already-snake_case keys untouched when no camelCase counterpart is present", () => {
    const result = normalizeKeysToSnake(
      {
        created_at: "2026-02-01T00:00:00.000Z",
        is_chomesh: false,
        payment_method: "cash",
        amount: 5,
      },
      TRANSACTION_CAMEL_TO_SNAKE,
      TRANSACTION_KEYS_TO_DROP_ON_INSERT,
    );

    expect(result).toEqual({
      created_at: "2026-02-01T00:00:00.000Z",
      is_chomesh: false,
      payment_method: "cash",
      amount: 5,
    });
  });

  it("skips remapping when the camelCase value is undefined so snake_case can win", () => {
    const result = normalizeKeysToSnake(
      {
        createdAt: undefined,
        created_at: "2026-03-01T00:00:00.000Z",
        isChomesh: undefined,
        is_chomesh: true,
      },
      TRANSACTION_CAMEL_TO_SNAKE,
      [],
    );

    expect(result).toEqual({
      createdAt: undefined,
      created_at: "2026-03-01T00:00:00.000Z",
      isChomesh: undefined,
      is_chomesh: true,
    });
  });

  it("overwrites an existing snake_case value when camelCase is defined", () => {
    const result = normalizeKeysToSnake(
      {
        paymentMethod: "bank_transfer",
        payment_method: "cash",
        conversionRate: 4.1,
        conversion_rate: 1,
      },
      TRANSACTION_CAMEL_TO_SNAKE,
      [],
    );

    expect(result).toEqual({
      payment_method: "bank_transfer",
      conversion_rate: 4.1,
    });
  });

  it("preserves null and falsy mapped values while still renaming the key", () => {
    const result = normalizeKeysToSnake(
      {
        originalAmount: null,
        originalCurrency: "",
        isChomesh: false,
        executionCount: 0,
      },
      TRANSACTION_CAMEL_TO_SNAKE,
      [],
    );

    expect(result).toEqual({
      original_amount: null,
      original_currency: "",
      is_chomesh: false,
      execution_count: 0,
    });
  });

  it("returns a shallow copy and does not mutate the input object", () => {
    const input = {
      createdAt: "2026-04-01T00:00:00.000Z",
      amount: 9,
      id: "keep-on-input",
    };
    const snapshot = { ...input };

    const result = normalizeKeysToSnake(
      input,
      TRANSACTION_CAMEL_TO_SNAKE,
      TRANSACTION_KEYS_TO_DROP_ON_INSERT,
    );

    expect(input).toEqual(snapshot);
    expect(result).not.toBe(input);
    expect(result).toEqual({
      created_at: "2026-04-01T00:00:00.000Z",
      amount: 9,
    });
  });

  it("handles an empty object and unknown keys without inventing fields", () => {
    expect(
      normalizeKeysToSnake({}, TRANSACTION_CAMEL_TO_SNAKE, TRANSACTION_KEYS_TO_DROP_ON_INSERT),
    ).toEqual({});

    expect(
      normalizeKeysToSnake(
        { customField: "kept", nested: { a: 1 } },
        TRANSACTION_CAMEL_TO_SNAKE,
        TRANSACTION_KEYS_TO_DROP_ON_INSERT,
      ),
    ).toEqual({ customField: "kept", nested: { a: 1 } });
  });

  it("drops both camelCase and snake_case variants listed in keysToDrop after remapping", () => {
    const result = normalizeKeysToSnake(
      {
        recurringDayOfMonth: 15,
        recurring_day_of_month: 20,
        recurringTotalCount: 6,
        amount: 50,
      },
      TRANSACTION_CAMEL_TO_SNAKE,
      TRANSACTION_KEYS_TO_DROP_ON_INSERT,
    );

    expect(result).toEqual({ amount: 50 });
  });
});
