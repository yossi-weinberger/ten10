import { describe, it, expect } from "vitest";
import { accumulateTitheBalance as balance } from "./maaser-year-summary";
import {
  buildReport,
  reportDates,
  difference,
  historicalShare,
  grouped,
  upcoming,
  total,
  daySeries,
  instalment,
  spendingHistory,
  closedMonths,
  previousHebrewSeason,
} from "./report";
import type { Transaction, RecurringTransaction } from "@/types/transaction";
function row(
  type: Transaction["type"],
  amount: number,
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    type,
    amount,
    date: "2026-12-01",
    currency: "ILS",
    category: null,
    recipient: null,
    user_id: null,
    description: null,
    payment_method: null,
    id: "x",
    created_at: "",
    updated_at: "",
    is_chomesh: false,
    ...overrides,
  };
}
const order: RecurringTransaction = {
  id: "order",
  type: "expense",
  amount: 30,
  currency: "ILS",
  status: "active",
  frequency: "weekly",
  calendar_type: "gregorian",
  anchor_month_code: null,
  execution_count: 2,
  start_date: "2026-11-17",
  next_due_date: "2026-12-01",
};
describe("analytics snapshot", () => {
  it("bridges both balances, separating exempt income and personal donations from posted cash", () => {
    const opening = row("initial_balance", 200);
    const rows = [
      row("income", 8000),
      row("income", 2000, { is_chomesh: true }),
      row("recognized-expense", 1000),
      row("expense", 7000),
      row("exempt-income", 500),
      row("donation", 900),
      row("non_tithe_donation", 150),
    ];
    const r = buildReport(
      rows,
      [],
      balance([opening]),
      balance([opening, ...rows]),
    );
    expect(r.verified).toBe(true);
    expect(r.ledger.map((l) => l.amount)).toEqual([1000, 200, -100, -900, 0]);
    expect(r.closing).toEqual({
      maaser_balance: 200,
      chomesh_balance: 200,
      total_balance: 400,
    });
    expect(r.current.net).toBe(1450);
    expect(daySeries(rows, "tithe", 200)[0].value).toBe(400);
    expect(buildReport(rows, null, balance([]), r.closing).verified).toBe(
      false,
    );
  });
  it("includes gifts in outflow and excludes balance adjustments from cash flow", () => {
    const rows = [
      row("income", 10000),
      row("expense", 8000),
      row("donation", 2500),
      row("initial_balance", 300),
    ];
    const result = buildReport(rows, null, balance([]), balance(rows));
    expect(result.current.net).toBe(-500);
    expect(result.ledger[4].amount).toBe(300);
    expect(daySeries(rows, "household", 0)[0].value).toBe(-500);
    expect(difference(43, 0)).toEqual({ amount: 43, percent: null });
    expect(difference(43, null)).toBeNull();
  });
  it("retains completed orders in history, never in the forecast", () => {
    const rows = [1, 2].map((i) =>
      row("non_tithe_donation", 1, {
        id: String(i),
        source_recurring_id: order.id,
      }),
    );
    expect(historicalShare(rows)).toMatchObject({
      sum: 2,
      amount: 2,
      percent: 100,
    });
    expect(
      buildReport(rows, null, balance([]), balance(rows)).credited,
    ).toHaveLength(0);
    expect(
      upcoming(
        [
          { ...order, status: "completed" },
          { ...order, status: "paused" },
        ],
        rows,
        order.next_due_date,
      ),
    ).toEqual([]);
  });
  it("skips duplicate dates and re-dated occurrences, ends on time and flags overdue only once", () => {
    const record = row("expense", 30, { source_recurring_id: order.id });
    expect(upcoming([order], [record], record.date).map((i) => i.date)).toEqual(
      ["2026-12-08"],
    );
    expect(
      upcoming(
        [{ ...order, total_occurrences: 3 }],
        [{ ...record, date: "2026-12-02", occurrence_number: 3 }],
        record.date,
      ),
    ).toEqual([]);
    expect(upcoming([order], [], "2026-12-02")).toHaveLength(1);
    expect(
      upcoming([{ ...order, frequency: "daily" }], [], record.date),
    ).toHaveLength(14);
  });
  it("preserves the full denominator, blank recipients, custom labels and categories lost since last period", () => {
    const recipients = Array.from({ length: 51 }, (_, i) =>
      row("donation", i + 1, { recipient: i ? "Name".repeat(80) + i : "  " }),
    );
    const groups = grouped(recipients, undefined, "recipient");
    expect(groups).toHaveLength(51);
    expect(total(groups)).toBe(total(recipients));
    const categories = Array.from({ length: 12 }, (_, i) =>
      row("expense", 10, { category: i ? String(i) : null }),
    );
    const result = grouped(
      categories,
      [row("expense", 23, { category: "other" })],
      "category",
    );
    expect(result).toHaveLength(13);
    expect(result.find((g) => g.key === "other")?.change?.amount).toBe(-23);
    expect(result.find((g) => !g.key)?.amount).toBe(10);
  });
  it("matches full months, leap February, single days, open and closed Maaser years", () => {
    const today = "2024-03-31";
    expect(
      reportDates({ selection: "month", offset: 0 }, "gregorian", today)
        .previous?.endDate,
    ).toBe("2024-02-29");
    expect(
      reportDates({ selection: "month", offset: -1 }, "gregorian", today)
        .previous?.endDate,
    ).toBe("2024-01-31");
    expect(
      reportDates(
        {
          selection: "custom",
          offset: 0,
          custom: { startDate: today, endDate: today },
        },
        "gregorian",
        today,
      ).previous,
    ).toEqual({ startDate: "2024-03-30", endDate: "2024-03-30" });
    expect(
      reportDates({ selection: "maaser", offset: 0 }, "gregorian", "2026-12-27")
        .range,
    ).toEqual({ startDate: "2026-09-12", endDate: "2026-12-27" });
    expect(
      reportDates({ selection: "maaser", offset: -1 }, "hebrew", "2026-12-27")
        .range.endDate,
    ).toBe("2026-09-11");
    expect(
      reportDates({ selection: "all", offset: 0 }, "gregorian", today).previous,
    ).toBeNull();
  });
  it("steps across both Adars and compares Hebrew seasons by month code", () => {
    const a = reportDates(
      { selection: "month", offset: 0 },
      "hebrew",
      "2024-03-22",
    );
    expect(a.range.startDate).toBe("2024-03-11");
    expect(a.previous?.startDate).toBe("2024-02-10");
    expect(previousHebrewSeason(a.range)?.endDate).toBe("2023-03-05");
    expect(previousHebrewSeason(a.previous!)?.endDate).toBeTruthy();
  });
  it("does not impute missing history or record a goal as a transaction", () => {
    const months = closedMonths("2026-12-27", "gregorian");
    const rows = months.flatMap(({ startDate }, i) => [
      row("income", 100, { date: startDate }),
      row("expense", [5, 70, 10][i], { date: startDate }),
    ]);
    expect(spendingHistory(months, rows).median).toBe(10);
    expect(spendingHistory(months, rows.slice(1)).median).toBeNull();
    expect(instalment(1000, 200, 3)).toBe(266.67);
    expect(instalment(10, 15, 1)).toBe(0);
    expect(instalment(100, 0, 0)).toBeNull();
  });
});
