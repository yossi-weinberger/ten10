import type { Transaction } from "@/types/transaction";
import { getPlatform } from "@/lib/platformManager";
import { supabase } from "@/lib/supabaseClient";
import {
  invokeDesktopFilteredTransactions,
  invokeDesktopFilteredTransactionsAllPages,
} from "@/lib/tableTransactions/desktop-filtered-transactions-invoke";
import { addIsoDays } from "@/lib/calendar";
import { ALL_TIME_START_DATE } from "@/lib/utils/date-range";
import { buildReport, type Period } from "@/lib/analytics/report";
import { fetchServerTitheBalanceAsOf } from "./analytics.service";
import { fetchActiveRecurring } from "./insights.service";

const pageSize = 500;
export async function fetchReportRows(
  period: Period,
  userId: string | null,
  signal: AbortSignal,
): Promise<Transaction[]> {
  const { startDate, endDate } = period;
  if (getPlatform() === "desktop")
    return invokeDesktopFilteredTransactionsAllPages({
      filters: { dateFrom: startDate, dateTo: endDate },
    });
  if (getPlatform() !== "web" || !userId)
    throw new Error("Missing report context");
  const rows: Transaction[] = [];
  // Stable ordering, exact count and duplicate check prevent a truncated breakdown.
  let expected: number | null = null;
  do {
    signal.throwIfAborted();
    const { data, count, error } = await supabase
      .from("transactions")
      .select("*", { count: "exact" })
      .eq("user_id", userId)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: false })
      .order("id", { ascending: false })
      .range(rows.length, rows.length + pageSize - 1)
      .abortSignal(signal);
    if (error) throw error;
    if (
      !data ||
      count == null ||
      (expected !== null && count !== expected) ||
      (!data.length && count > rows.length)
    )
      throw new Error("Incomplete report");
    expected = count;
    rows.push(...(data as Transaction[]));
  } while (rows.length < expected);
  if (new Set(rows.map((r) => r.id)).size !== expected)
    throw new Error("Changed during pagination");
  return rows;
}
async function lastActivity(
  userId: string | null,
  before: string,
  signal: AbortSignal,
) {
  if (getPlatform() === "desktop") {
    const response = await invokeDesktopFilteredTransactions({
      filters: { dateTo: before },
      pagination: { limit: 1 },
    });
    return response.transactions[0]?.date;
  }
  if (!userId) return;
  const { data, error } = await supabase
    .from("transactions")
    .select("date")
    .eq("user_id", userId)
    .lte("date", before)
    .order("date", { ascending: false })
    .limit(1)
    .abortSignal(signal);
  if (error) throw error;
  return data?.[0]?.date as string | undefined;
}
// As-of balances include older transactions outside both visible periods.
// Inspect primary currencies only. Original amounts are already converted.
async function mixedOpening(
  userId: string | null,
  before: string,
  currency: string,
  signal: AbortSignal,
) {
  const types = ["income", "donation", "recognized-expense", "initial_balance"];
  if (getPlatform() === "desktop") {
    const historical = await invokeDesktopFilteredTransactionsAllPages({
      filters: { dateTo: before, types },
    });
    return historical.some((row) => row.currency !== currency);
  }
  if (!userId || getPlatform() !== "web")
    throw new Error("Missing report context");
  const { data, error } = await supabase
    .from("transactions")
    .select("currency")
    .eq("user_id", userId)
    .lte("date", before)
    .in("type", types)
    .neq("currency", currency)
    .limit(1)
    .abortSignal(signal);
  if (error) throw error;
  return !!data?.length;
}
export async function fetchReport(
  range: Period,
  previous: Period | null,
  userId: string | null,
  currency: string,
  signal: AbortSignal,
) {
  const before =
    range.startDate === ALL_TIME_START_DATE
      ? null
      : addIsoDays(range.startDate, -1);
  const [opening, closing, rows, prior, currencyMismatch] = await Promise.all([
    before
      ? fetchServerTitheBalanceAsOf(userId, before)
      : { total_balance: 0, maaser_balance: 0, chomesh_balance: 0 },
    fetchServerTitheBalanceAsOf(userId, range.endDate),
    fetchReportRows(range, userId, signal),
    previous ? fetchReportRows(previous, userId, signal) : null,
    before ? mixedOpening(userId, before, currency, signal) : false,
  ]);
  signal.throwIfAborted();
  if (!opening || !closing) throw new Error("Missing balance");
  const mixed =
    currencyMismatch ||
    rows.some((r) => r.currency !== currency) ||
    !!prior?.some((r) => r.currency !== currency);
  const last =
    !rows.length && before
      ? await lastActivity(userId, before, signal)
      : undefined;
  return { report: buildReport(rows, prior, opening, closing), mixed, last };
}
export async function fetchSchedule(
  today: string,
  userId: string | null,
  signal: AbortSignal,
) {
  const orders = await fetchActiveRecurring();
  const startDate = orders.reduce(
    (date, o) =>
      o.next_due_date && o.next_due_date < date ? o.next_due_date : date,
    today,
  );
  const posted = orders.length
    ? await fetchReportRows(
        { startDate, endDate: addIsoDays(today, 13) },
        userId,
        signal,
      )
    : [];
  return { orders, posted };
}
