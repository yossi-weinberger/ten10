import type { CalendarType } from "@/lib/calendar";
import { formatLocalDate, parseLocalDate } from "@/lib/utils/local-date";
import { defaultFilters, type Filters, type Mode } from "./report";

export interface ReportView {
  filters: Filters;
  mode: Mode;
  family: "income" | "expenses";
  byChange: boolean;
  byNote: boolean;
  more: boolean;
  chart: "bar" | "pie";
  paymentChart: "bar" | "pie";
  activityLayout: "grid" | "list";
  activityKind: "all" | "income" | "expenses" | "donations";
  activityMeasure: "amount" | "count";
  calendar?: CalendarType;
}
export const defaultView: ReportView = {
  filters: defaultFilters,
  mode: "tithe",
  family: "expenses",
  byChange: false,
  byNote: false,
  more: false,
  chart: "bar",
  paymentChart: "bar",
  activityLayout: "grid",
  activityKind: "all",
  activityMeasure: "count",
};
function validDate(value: unknown, today: string): value is string {
  return (
    typeof value === "string" &&
    value >= "1960-01-01" &&
    value <= today &&
    formatLocalDate(parseLocalDate(value)) === value
  );
}
// Only explicitly selected UI settings may cross the persistence boundary.
// Relative periods are evaluated at open time, custom dates remain fixed.
export function parsePreset(
  raw: string | null,
  today: string,
): ReportView | undefined {
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    if (
      !data ||
      !["tithe", "household"].includes(data.mode) ||
      !["income", "expenses"].includes(data.family)
    )
      return;
    // The original bookmark stored just the selection at the top level.
    const source = data.filters ?? { selection: data.selection, offset: 0 };
    const { selection, offset, custom } = source;
    if (
      !["month", "year", "all", "maaser", "custom"].includes(selection) ||
      !Number.isInteger(offset) ||
      offset > 0 ||
      offset < -1000 ||
      (selection === "maaser" && offset < -100) ||
      (selection !== "maaser" && selection !== "month" && offset !== 0)
    )
      return;
    const filters: Filters = { selection, offset };
    if (selection === "custom") {
      if (
        !validDate(custom?.startDate, today) ||
        !validDate(custom?.endDate, today) ||
        custom.startDate > custom.endDate
      )
        return;
      filters.custom = { startDate: custom.startDate, endDate: custom.endDate };
    }
    if (source.seasonal && (selection === "month" || selection === "custom"))
      filters.seasonal = true;
    return {
      filters,
      mode: data.mode,
      family: data.family,
      byChange: data.byChange === true,
      byNote: data.byNote === true,
      more: data.more === true,
      chart: data.chart === "pie" ? "pie" : "bar",
      paymentChart: data.paymentChart === "pie" ? "pie" : "bar",
      activityLayout: data.activityLayout === "list" ? "list" : "grid",
      activityMeasure: data.activityMeasure === "amount" ? "amount" : "count",
      activityKind: ["income", "expenses", "donations"].includes(
        data.activityKind,
      )
        ? data.activityKind
        : "all",
      calendar: ["gregorian", "hebrew"].includes(data.calendar)
        ? data.calendar
        : undefined,
    };
  } catch {
    return;
  }
}
const key = (owner: string) => "ten10:report-preset:" + owner;
export function readPreset(owner: string, today: string) {
  try {
    return parsePreset(localStorage.getItem(key(owner)), today);
  } catch {
    return;
  }
}
export function storePreset(owner: string, preset: ReportView | undefined) {
  try {
    if (preset) localStorage.setItem(key(owner), JSON.stringify(preset));
    else localStorage.removeItem(key(owner));
    return true;
  } catch {
    return false;
  }
}
