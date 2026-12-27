import { describe, it, expect } from "vitest";
import { parsePreset, defaultView } from "./report-preferences";
import { reportDates, grouped } from "./report";
import { pieSlices, slicePath } from "./visuals";
import type { Transaction } from "@/types/transaction";

const today = "2026-12-27";
const parse = (filters: unknown) =>
  parsePreset(
    JSON.stringify({
      ...defaultView,
      calendar: "hebrew",
      chart: "pie",
      filters,
    }),
    today,
  );
describe("opening view", () => {
  it("keeps fixed dates and presentation settings but drops any extra fields", () => {
    const dates = { startDate: "2026-05-01", endDate: "2026-06-05" };
    const view = parse({
      selection: "custom",
      offset: 0,
      custom: { ...dates, recipient: "private" },
    });
    expect(view?.filters.custom).toEqual(dates);
    expect(view?.calendar).toBe("hebrew");
    expect(view?.chart).toBe("pie");
    expect(reportDates(view!.filters, "hebrew", "2027-01-03").range).toEqual(
      dates,
    );
  });
  it("moves a previous-month bookmark across year boundaries", () => {
    const view = parse({ selection: "month", offset: -1 });
    expect(reportDates(view!.filters, "gregorian", "2027-01-03").range).toEqual(
      { startDate: "2026-12-01", endDate: "2026-12-31" },
    );
  });
  it("reads the previous bookmark format", () => {
    expect(
      parsePreset(
        JSON.stringify({
          selection: "year",
          mode: "household",
          family: "income",
        }),
        today,
      )?.filters,
    ).toEqual({ selection: "year", offset: 0 });
  });
  it("discards invalid, future, and reversed dates", () => {
    for (const startDate of ["2026-02-30", "2026-12-28", "2026-05-01", ""])
      expect(
        parse({
          selection: "custom",
          offset: 0,
          custom: { startDate, endDate: "2026-04-01" },
        }),
      ).toBeUndefined();
    expect(parse({ selection: "month", offset: 1 })).toBeUndefined();
    expect(parsePreset("{}", today)).toBeUndefined();
  });
});
it("keeps small categories and their rows in the last pie segment", () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({
    id: String(i),
    recipient: "item" + i,
    amount: i + 1,
  })) as Transaction[];
  const slices = pieSlices(grouped(rows, undefined, "recipient"), 36);
  expect(slices).toHaveLength(6);
  expect(slices[slices.length - 1]).toMatchObject({ amount: 6, other: 3, end: 1 });
  expect(slices.flatMap((s) => s.rows)).toHaveLength(8);
  expect(pieSlices([], 0)).toEqual([]);
  expect(slicePath(0, 1)).not.toContain("NaN");
});
