import { describe, expect, it } from "vitest";
import {
  formatAdminMixedAmount,
  sortAdminCurrencies,
  sumSelectedCurrencyTotals,
  type AdminCurrencyAmounts,
} from "./admin-currency.utils";

const sampleByCurrency: Record<string, AdminCurrencyAmounts> = {
  ILS: {
    income: 200_000,
    expenses: 48_000,
    donations: 29_000,
    exempt_income: 100,
    recognized_expenses: 200,
    non_tithe_donation: 50,
  },
  GBP: {
    income: 15_249.55,
    expenses: 56.57,
    donations: 634.19,
  },
  USD: {
    income: 1_000,
    expenses: 250,
    donations: 75,
    exempt_income: 10,
    recognized_expenses: 5,
    non_tithe_donation: 2,
  },
};

describe("sortAdminCurrencies", () => {
  it("puts ILS first, USD second, then alphabetical for the rest", () => {
    expect(sortAdminCurrencies(["GBP", "USD", "CAD", "ILS", "EUR"])).toEqual([
      "ILS",
      "USD",
      "CAD",
      "EUR",
      "GBP",
    ]);
  });

  it("keeps a single ILS entry first", () => {
    expect(sortAdminCurrencies(["ILS"])).toEqual(["ILS"]);
  });

  it("orders USD ahead of other non-ILS codes", () => {
    expect(sortAdminCurrencies(["EUR", "USD", "AUD"])).toEqual([
      "USD",
      "AUD",
      "EUR",
    ]);
  });

  it("returns an empty array for an empty input", () => {
    expect(sortAdminCurrencies([])).toEqual([]);
  });

  it("does not mutate the input array", () => {
    const input = ["GBP", "ILS", "USD"];
    const sorted = sortAdminCurrencies(input);
    expect(input).toEqual(["GBP", "ILS", "USD"]);
    expect(sorted).not.toBe(input);
    expect(sorted).toEqual(["ILS", "USD", "GBP"]);
  });
});

describe("sumSelectedCurrencyTotals", () => {
  it("sums selected currencies including optional related fields", () => {
    const totals = sumSelectedCurrencyTotals(sampleByCurrency, ["ILS", "GBP"]);
    expect(totals.income).toBeCloseTo(215_249.55);
    expect(totals.expenses).toBeCloseTo(48_056.57);
    expect(totals.donations).toBeCloseTo(29_634.19);
    expect(totals.exempt_income).toBe(100);
    expect(totals.recognized_expenses).toBe(200);
    expect(totals.non_tithe_donation).toBe(50);
    expect(totals.total_managed).toBeCloseTo(
      215_249.55 + 48_056.57 + 29_634.19,
    );
  });

  it("ignores currencies that are not selected", () => {
    const totals = sumSelectedCurrencyTotals(sampleByCurrency, ["USD"]);
    expect(totals).toEqual({
      income: 1_000,
      expenses: 250,
      donations: 75,
      exempt_income: 10,
      recognized_expenses: 5,
      non_tithe_donation: 2,
      total_managed: 1_325,
    });
  });

  it("returns zeros when the selection is empty", () => {
    expect(sumSelectedCurrencyTotals(sampleByCurrency, [])).toEqual({
      income: 0,
      expenses: 0,
      donations: 0,
      exempt_income: 0,
      recognized_expenses: 0,
      non_tithe_donation: 0,
      total_managed: 0,
    });
  });

  it("returns zeros when byCurrency is null or undefined", () => {
    expect(sumSelectedCurrencyTotals(null, ["ILS"])).toEqual({
      income: 0,
      expenses: 0,
      donations: 0,
      exempt_income: 0,
      recognized_expenses: 0,
      non_tithe_donation: 0,
      total_managed: 0,
    });
    expect(sumSelectedCurrencyTotals(undefined, ["USD"])).toEqual({
      income: 0,
      expenses: 0,
      donations: 0,
      exempt_income: 0,
      recognized_expenses: 0,
      non_tithe_donation: 0,
      total_managed: 0,
    });
  });

  it("skips missing currency rows in the map", () => {
    const totals = sumSelectedCurrencyTotals(sampleByCurrency, [
      "ILS",
      "JPY",
    ]);
    expect(totals.income).toBe(200_000);
    expect(totals.total_managed).toBe(200_000 + 48_000 + 29_000);
  });

  it("treats non-finite and non-number amounts as zero", () => {
    const dirty: Record<string, AdminCurrencyAmounts> = {
      ILS: {
        income: Number.NaN,
        expenses: Number.POSITIVE_INFINITY,
        donations: "bad" as unknown as number,
        exempt_income: undefined,
        recognized_expenses: null as unknown as number,
        non_tithe_donation: 12,
      },
    };

    expect(sumSelectedCurrencyTotals(dirty, ["ILS"])).toEqual({
      income: 0,
      expenses: 0,
      donations: 0,
      exempt_income: 0,
      recognized_expenses: 0,
      non_tithe_donation: 12,
      total_managed: 0,
    });
  });

  it("computes total_managed from income + expenses + donations only", () => {
    const totals = sumSelectedCurrencyTotals(
      {
        EUR: {
          income: 10,
          expenses: 3,
          donations: 2,
          exempt_income: 100,
          recognized_expenses: 50,
          non_tithe_donation: 25,
        },
      },
      ["EUR"],
    );

    expect(totals.total_managed).toBe(15);
    expect(totals.exempt_income).toBe(100);
  });

  it("accepts sparse currency rows with missing optional fields", () => {
    const totals = sumSelectedCurrencyTotals(
      {
        CAD: {
          income: 40,
        },
      },
      ["CAD"],
    );

    expect(totals).toEqual({
      income: 40,
      expenses: 0,
      donations: 0,
      exempt_income: 0,
      recognized_expenses: 0,
      non_tithe_donation: 0,
      total_managed: 40,
    });
  });
});

describe("formatAdminMixedAmount", () => {
  it("formats a single selected currency with a currency style", () => {
    const label = formatAdminMixedAmount(200_000, ["ILS"], "he-IL");
    expect(label).toMatch(/200/);
    expect(label).toMatch(/₪|ILS/);
  });

  it("formats USD with a dollar glyph for a single selection", () => {
    const label = formatAdminMixedAmount(1_250, ["USD"], "en-US");
    expect(label).toMatch(/1,?250/);
    expect(label).toMatch(/\$|USD/);
  });

  it("uses compact formatting when multiple currencies are selected", () => {
    const label = formatAdminMixedAmount(215_000, ["ILS", "GBP"], "en-US");
    expect(label).toMatch(/215/);
    expect(label).not.toContain("₪");
    expect(label).not.toContain("£");
    expect(label).not.toContain("$");
  });

  it("uses compact formatting when nothing is selected", () => {
    const label = formatAdminMixedAmount(0, [], "en-US");
    expect(label).toMatch(/0/);
    expect(label).not.toContain("₪");
  });

  it("falls back to compact formatting for an invalid currency code", () => {
    const label = formatAdminMixedAmount(1_500, ["NOTREAL"], "en-US");
    expect(label).toMatch(/1\.5K|1,500|1500/);
    expect(label).not.toContain("NOTREAL");
  });

  it("rounds single-currency amounts to whole units", () => {
    const label = formatAdminMixedAmount(99.7, ["USD"], "en-US");
    expect(label).toMatch(/100|99/);
    expect(label).not.toMatch(/\.\d/);
  });
});
