import { describe, expect, it } from "vitest";
import type { RecurringTransaction } from "@/types/transaction";
import type { ImportNormalizedRow } from "./import-session.types";
import { checkRecurringWarning } from "./recurring-warning-detector";

function normalized(
  overrides: Partial<ImportNormalizedRow> = {},
): ImportNormalizedRow {
  return {
    date: "2026-10-02",
    amount: 5000,
    currency: "ILS",
    type: "income",
    description: "Salary",
    category: "salary",
    recipient: null,
    payment_method: null,
    is_chomesh: false,
    original_amount: null,
    original_currency: null,
    conversion_rate: null,
    conversion_date: null,
    rate_source: null,
    source_recurring_id: null,
    occurrence_number: null,
    ...overrides,
  };
}

function recurring(
  overrides: Partial<RecurringTransaction> = {},
): RecurringTransaction {
  return {
    id: "rec-1",
    status: "active",
    start_date: "2026-01-02",
    next_due_date: "2026-10-02",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    day_of_month: 2,
    execution_count: 1,
    description: "Salary",
    amount: 5000,
    currency: "ILS",
    type: "income",
    ...overrides,
  };
}

describe("checkRecurringWarning", () => {
  it("returns null for an empty recurring list", () => {
    expect(checkRecurringWarning(normalized(), [])).toBeNull();
  });

  it("flags an exact monthly match as possible_recurring", () => {
    expect(checkRecurringWarning(normalized(), [recurring()])).toEqual({
      code: "possible_recurring",
    });
  });

  it("matches paused recurring transactions and skips completed/cancelled", () => {
    expect(
      checkRecurringWarning(normalized(), [recurring({ status: "paused" })]),
    ).toEqual({ code: "possible_recurring" });

    expect(
      checkRecurringWarning(normalized(), [
        recurring({ status: "completed" }),
        recurring({ status: "cancelled" }),
      ]),
    ).toBeNull();
  });

  it("requires matching currency and type", () => {
    expect(
      checkRecurringWarning(normalized({ currency: "USD" }), [recurring()]),
    ).toBeNull();
    expect(
      checkRecurringWarning(normalized({ type: "expense" }), [recurring()]),
    ).toBeNull();
  });

  it("allows amount differences within 5% plus a 0.01 absolute cushion", () => {
    // 5% of 5000 = 250; exact percentage boundary stays inside the gate.
    expect(
      checkRecurringWarning(normalized({ amount: 5250 }), [recurring()]),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ amount: 4750 }), [recurring()]),
    ).toEqual({ code: "possible_recurring" });

    // Integer amounts avoid float noise around the +0.01 cushion:
    // tolerance = 100 * 0.05 = 5; allowed diff <= 5.01 → 105 matches, 106 does not.
    const hundred = [recurring({ amount: 100, description: undefined })];
    expect(
      checkRecurringWarning(normalized({ amount: 105, description: null }), hundred),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ amount: 106, description: null }), hundred),
    ).toBeNull();

    expect(
      checkRecurringWarning(normalized({ amount: 5260 }), [recurring()]),
    ).toBeNull();
    expect(
      checkRecurringWarning(normalized({ amount: 4740 }), [recurring()]),
    ).toBeNull();
  });

  it("enforces ±3 day-of-month tolerance for monthly schedules", () => {
    const list = [recurring({ day_of_month: 15 })];

    expect(
      checkRecurringWarning(normalized({ date: "2026-10-12" }), list),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ date: "2026-10-18" }), list),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ date: "2026-10-11" }), list),
    ).toBeNull();
    expect(
      checkRecurringWarning(normalized({ date: "2026-10-19" }), list),
    ).toBeNull();
  });

  it("uses local calendar day boundaries, not UTC midnight shifting", () => {
    // parseLocalDate("YYYY-MM-DD") builds a local Date; day-of-month must stay
    // stable under TZ=UTC and TZ=Asia/Jerusalem for the same calendar string.
    const list = [recurring({ day_of_month: 1 })];
    expect(
      checkRecurringWarning(normalized({ date: "2026-03-01" }), list),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ date: "2026-03-04" }), list),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ date: "2026-03-05" }), list),
    ).toBeNull();

    const endOfMonth = [recurring({ day_of_month: 31 })];
    expect(
      checkRecurringWarning(normalized({ date: "2026-01-28" }), endOfMonth),
    ).toEqual({ code: "possible_recurring" });
    expect(
      checkRecurringWarning(normalized({ date: "2026-01-27" }), endOfMonth),
    ).toBeNull();
  });

  it("skips day-of-month gating when frequency is not monthly", () => {
    const weekly = recurring({
      frequency: "weekly",
      day_of_month: 2,
    });
    expect(
      checkRecurringWarning(normalized({ date: "2026-10-20" }), [weekly]),
    ).toEqual({ code: "possible_recurring" });
  });

  it("skips day-of-month gating when monthly day_of_month is missing", () => {
    const noDay = recurring({ day_of_month: undefined });
    expect(
      checkRecurringWarning(normalized({ date: "2026-10-20" }), [noDay]),
    ).toEqual({ code: "possible_recurring" });
  });

  it("matches when either description is empty after trim", () => {
    expect(
      checkRecurringWarning(normalized({ description: null }), [
        recurring({ description: "Salary" }),
      ]),
    ).toEqual({ code: "possible_recurring" });

    expect(
      checkRecurringWarning(normalized({ description: "Salary" }), [
        recurring({ description: undefined }),
      ]),
    ).toEqual({ code: "possible_recurring" });

    expect(
      checkRecurringWarning(normalized({ description: "   " }), [
        recurring({ description: "  " }),
      ]),
    ).toEqual({ code: "possible_recurring" });
  });

  it("uses case-insensitive exact and substring fuzzy description matching", () => {
    expect(
      checkRecurringWarning(normalized({ description: "  SALARY  " }), [
        recurring({ description: "salary" }),
      ]),
    ).toEqual({ code: "possible_recurring" });

    // shorter length 10 => prefix length ceil(10 * 0.6) = 6 ("Monthl")
    expect(
      checkRecurringWarning(normalized({ description: "Monthly Pay" }), [
        recurring({ description: "Monthly Salary Deposit" }),
      ]),
    ).toEqual({ code: "possible_recurring" });

    expect(
      checkRecurringWarning(normalized({ description: "Bonus" }), [
        recurring({ description: "Salary" }),
      ]),
    ).toBeNull();
  });

  it("rejects fuzzy matches when the shorter description is under 4 chars", () => {
    expect(
      checkRecurringWarning(normalized({ description: "Pay" }), [
        recurring({ description: "Payment" }),
      ]),
    ).toBeNull();
  });

  it("returns the first matching recurring entry and ignores later mismatches", () => {
    const result = checkRecurringWarning(normalized(), [
      recurring({
        id: "miss",
        currency: "USD",
        description: "Other",
      }),
      recurring({ id: "hit", description: "Salary" }),
      recurring({ id: "later", amount: 1 }),
    ]);
    expect(result).toEqual({ code: "possible_recurring" });
  });
});
