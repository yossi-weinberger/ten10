import { normalizeCategoryAlias } from "../../../supabase/functions/_shared/transaction-domain/category-keys";
import { normalizePaymentMethodValue } from "../../../supabase/functions/_shared/transaction-domain/payment-method-keys";
import type { Transaction, RecurringTransaction } from "@/types/transaction";
import {
  accumulateTitheBalance,
  type TitheBalanceBreakdown,
} from "@/lib/analytics/maaser-year-summary";
import {
  addIsoDays,
  advanceRecurringDate,
  getCalendarAdapter,
  getCurrentMaaserYear,
  getMaaserYearRange,
  type CalendarType,
} from "@/lib/calendar";
import {
  ALL_TIME_START_DATE,
  getPreviousPeriodRange,
} from "@/lib/utils/date-range";

export type Mode = "tithe" | "household";
export type Period = { startDate: string; endDate: string };
export type Selection = "month" | "year" | "all" | "custom" | "maaser";
export type Filters = {
  selection: Selection;
  offset: number;
  seasonal?: boolean;
  custom?: Period;
};
export const defaultFilters: Filters = { selection: "month", offset: 0 };
export function reportDates(
  filters: Filters,
  calendarType: CalendarType,
  today: string,
) {
  const adapter = getCalendarAdapter(calendarType);
  const { selection, offset, custom } = filters;
  const year = getCurrentMaaserYear(today) + offset;
  function current(): Period {
    if (selection === "custom" && custom) return custom;
    if (selection === "all")
      return { startDate: ALL_TIME_START_DATE, endDate: today };
    if (selection === "maaser") {
      const { startDate, endDate } = getMaaserYearRange(year);
      return { startDate, endDate: offset === 0 ? today : endDate };
    }
    if (selection === "year")
      return { startDate: adapter.startOfYear(today), endDate: today };
    const startDate = adapter.addMonths(adapter.startOfMonth(today), offset);
    return {
      startDate,
      endDate: offset === 0 ? today : adapter.endOfMonth(startDate),
    };
  }
  const range = current();
  const previous =
    filters.seasonal && selection !== "all"
      ? previousHebrewSeason(range)
      : selection === "month" && offset < 0
        ? {
            startDate: adapter.addMonths(range.startDate, -1),
            endDate: addIsoDays(range.startDate, -1),
          }
        : selection === "maaser" && offset < 0
          ? getMaaserYearRange(year - 1)
          : getPreviousPeriodRange(range.startDate, range.endDate, {
              selection: selection === "maaser" ? "year" : selection,
              calendarType: selection === "maaser" ? "hebrew" : calendarType,
            });
  return { range, previous, year };
}
export const families = ["income", "expenses", "donations"] as const;
export type Family = (typeof families)[number];
export function family(row: Pick<Transaction, "type">): Family | null {
  switch (row.type) {
    case "exempt-income":
    case "income":
      return "income";
    case "recognized-expense":
    case "expense":
      return "expenses";
    case "donation":
    case "non_tithe_donation":
      return "donations";
    case "initial_balance":
      return null;
  }
}
export function round(value: number) {
  const cents = Math.round(Math.abs(value) * 100 + 1e-8);
  return cents === 0 ? 0 : (Math.sign(value) * cents) / 100;
}
export function total(rows: Pick<Transaction, "amount">[]) {
  return round(rows.reduce((v, row) => v + row.amount, 0));
}
export function summarize(rows: Transaction[]) {
  const by: Record<Family, Transaction[]> = {
    income: [],
    expenses: [],
    donations: [],
  };
  for (const row of rows) {
    const key = family(row);
    if (key) by[key].push(row);
  }
  const income = total(by.income),
    expenses = total(by.expenses),
    donations = total(by.donations);
  return {
    rows,
    by,
    income,
    expenses,
    donations,
    net: round(income - expenses - donations),
  };
}
export function difference(now: number, before: number | null) {
  if (before === null) return null;
  return {
    amount: round(now - before),
    percent: before > 0 ? round(((now - before) * 100) / before) : null,
  };
}
export function buildReport(
  rows: Transaction[],
  prior: Transaction[] | null,
  opening: TitheBalanceBreakdown,
  closing: TitheBalanceBreakdown,
) {
  const current = summarize(rows);
  const taxable = rows.filter((r) => r.type === "income");
  const extra = taxable.filter((r) => r.is_chomesh);
  const deductions = rows.filter((r) => r.type === "recognized-expense");
  const credited = rows.filter((r) => r.type === "donation");
  const adjustments = rows.filter((r) => r.type === "initial_balance");
  const exempt = rows.filter((r) => r.type === "exempt-income");
  const personal = rows.filter((r) => r.type === "non_tithe_donation");
  const activity = accumulateTitheBalance(rows);
  const verified = (
    ["total_balance", "maaser_balance", "chomesh_balance"] as const
  ).every((k) => round(opening[k] + activity[k]) === round(closing[k]));
  const ledger = [
    {
      key: "base",
      amount: round(accumulateTitheBalance(taxable).maaser_balance),
      rows: taxable,
    },
    {
      key: "extra",
      amount: round(accumulateTitheBalance(extra).chomesh_balance),
      rows: extra,
    },
    {
      key: "deductions",
      amount: round(accumulateTitheBalance(deductions).total_balance),
      rows: deductions,
    },
    { key: "credited", amount: -total(credited), rows: credited },
    {
      key: "adjustments",
      amount: round(accumulateTitheBalance(adjustments).total_balance),
      rows: adjustments,
    },
  ] as const;
  const change = round(
    round(closing.total_balance) - round(opening.total_balance),
  );
  const rounding = change - ledger.reduce((a, l) => a + l.amount, 0);
  return {
    current,
    change,
    previous: prior ? summarize(prior) : null,
    opening,
    closing,
    ledger,
    verified,
    rounding: round(rounding),
    exempt,
    personal,
    credited,
  };
}
export type Report = ReturnType<typeof buildReport>;
export type GroupField =
  "category" | "recipient" | "description" | "payment_method";
export function grouped(
  rows: Transaction[],
  before: Transaction[] | undefined,
  field: GroupField,
) {
  const groups = new Map<
    string,
    { key: string; rows: Transaction[]; prior: Transaction[] }
  >();
  function collect(list: Transaction[], prop: "rows" | "prior") {
    for (const row of list) {
      const raw = row[field]?.trim() || "";
      const key =
        (field === "category"
          ? normalizeCategoryAlias(raw)
          : field === "payment_method"
            ? normalizePaymentMethodValue(raw)
            : raw) ?? "";
      const g = groups.get(key) ?? { key, rows: [], prior: [] };
      g[prop].push(row);
      groups.set(key, g);
    }
  }
  collect(rows, "rows");
  collect(before ?? [], "prior");
  return Array.from(groups.values(), (g) => ({
    ...g,
    amount: total(g.rows),
    change: difference(total(g.rows), before ? total(g.prior) : null),
  })).sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key));
}
export function historicalShare(rows: Transaction[]) {
  const linked = rows.filter((r) => r.source_recurring_id != null);
  const amount = total(linked),
    sum = total(rows);
  return {
    linked,
    amount,
    sum,
    percent: sum > 0 ? round((amount / sum) * 100) : null,
  };
}
export function daySeries(rows: Transaction[], mode: Mode, initial: number) {
  const daily = new Map<string, number>();
  for (const row of rows) {
    if (mode === "household" && row.type === "initial_balance") continue;
    const change =
      mode === "tithe"
        ? accumulateTitheBalance([row]).total_balance
        : family(row) === "income"
          ? row.amount
          : -row.amount;
    daily.set(row.date, (daily.get(row.date) ?? 0) + change);
  }
  let running = initial;
  return [...daily]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, change]) => ({ date, value: round((running += change)) }));
}
// Project only scheduled, unposted occurrences. Never treat a missed debit as paid.
export function upcoming(
  orders: RecurringTransaction[],
  posted: Transaction[],
  today: string,
) {
  const seen = new Set(
    posted
      .filter((r) => r.source_recurring_id)
      .map((r) => r.source_recurring_id + "|" + r.date),
  );
  const numbers = new Set(
    posted
      .filter((r) => r.source_recurring_id && r.occurrence_number != null)
      .map((r) => r.source_recurring_id + "|" + r.occurrence_number),
  );
  const end = addIsoDays(today, 13);
  const items: {
    order: RecurringTransaction;
    date: string;
    remaining: number | null;
  }[] = [];
  for (const order of orders) {
    if (order.status !== "active" || !order.next_due_date) continue;
    let date = order.next_due_date;
    const day =
      order.day_of_month ??
      getCalendarAdapter(order.calendar_type).fromIsoDate(order.start_date).day;
    for (let n = 0; date <= end && n < 15; n++) {
      const remaining =
        order.total_occurrences == null
          ? null
          : order.total_occurrences - order.execution_count - n;
      if (remaining !== null && remaining <= 0) break;
      if (
        !seen.has(order.id + "|" + date) &&
        !numbers.has(order.id + "|" + (order.execution_count + n + 1))
      )
        items.push({ order, date, remaining });
      if (date < today) break;
      date = advanceRecurringDate(date, {
        calendarType: order.calendar_type,
        dayOfMonth: day,
        frequency: order.frequency,
        anchorMonthCode: order.anchor_month_code,
      });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

// Match calendar dates, not a fixed 365-day offset. Collapsed Adar can reverse
// or overlap a range, in which case there is no useful seasonal comparison.
export function previousHebrewSeason(period: Period) {
  const calendar = getCalendarAdapter("hebrew");
  function shift(iso: string) {
    const { year, monthCode, day } = calendar.fromIsoDate(iso);
    return calendar.toIsoDate({ year: year - 1, monthCode, day }, "constrain");
  }
  const startDate = shift(period.startDate),
    endDate = shift(period.endDate);
  return startDate <= endDate && endDate < period.startDate
    ? { startDate, endDate }
    : null;
}
export function closedMonths(today: string, calendar: CalendarType) {
  const adapter = getCalendarAdapter(calendar);
  return [1, 2, 3].map((n) => {
    const startDate = adapter.addMonths(adapter.startOfMonth(today), -n);
    return { startDate, endDate: adapter.endOfMonth(startDate) };
  });
}
export function spendingHistory(months: Period[], rows: Transaction[]) {
  const periods = months.map((range) => {
    const summary = summarize(
      rows.filter((r) => r.date >= range.startDate && r.date <= range.endDate),
    );
    return {
      range,
      rows: summary.by.expenses,
      amount: summary.expenses,
      covered: !!summary.by.expenses.length && !!summary.by.income.length,
    };
  });
  const median =
    periods.length === 3 && periods.every((p) => p.covered)
      ? periods.map((p) => p.amount).sort((a, b) => a - b)[1]
      : null;
  return { periods, median };
}
export function instalment(
  target: number,
  allocated: number,
  remaining: number,
) {
  if (
    ![target, allocated, remaining].every(Number.isFinite) ||
    target <= 0 ||
    allocated < 0 ||
    !Number.isInteger(remaining) ||
    remaining < 1
  )
    return null;
  const cents = Math.max(
    0,
    Math.round(target * 100) - Math.round(allocated * 100),
  );
  return Math.ceil(cents / remaining) / 100;
}
