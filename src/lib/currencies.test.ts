import { describe, expect, it } from "vitest";
import {
  CURRENCIES,
  getCurrencySymbol,
  normalizeCurrencyCode,
  type CurrencyCode,
} from "./currencies";

describe("CURRENCIES catalog", () => {
  it("exposes a stable list of supported currency codes and symbols", () => {
    expect(CURRENCIES.map((currency) => currency.code)).toEqual([
      "ILS",
      "USD",
      "EUR",
      "CAD",
      "GBP",
      "AUD",
      "CHF",
      "ARS",
      "BRL",
      "ZAR",
      "MXN",
      "UAH",
    ]);

    expect(CURRENCIES.find((currency) => currency.code === "ILS")).toEqual({
      code: "ILS",
      symbol: "₪",
      name: "currencyNameILS",
    });
    expect(CURRENCIES.find((currency) => currency.code === "USD")?.symbol).toBe(
      "$",
    );
    expect(CURRENCIES.find((currency) => currency.code === "EUR")?.symbol).toBe(
      "€",
    );
  });

  it("keeps every catalog entry uniquely keyed by code", () => {
    const codes = CURRENCIES.map((currency) => currency.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("normalizeCurrencyCode", () => {
  it.each<[string, CurrencyCode]>([
    ["ILS", "ILS"],
    ["USD", "USD"],
    ["EUR", "EUR"],
    ["GBP", "GBP"],
    ["UAH", "UAH"],
  ])("keeps known code %j as %j", (input, expected) => {
    expect(normalizeCurrencyCode(input)).toBe(expected);
  });

  it.each([undefined, null, "", "ils", "JPY", "BTC", "XYZ"])(
    "falls back to ILS for unknown or missing code %j",
    (input) => {
      expect(normalizeCurrencyCode(input)).toBe("ILS");
    },
  );

  it("does not treat whitespace-padded codes as known", () => {
    expect(normalizeCurrencyCode(" USD ")).toBe("ILS");
  });
});

describe("getCurrencySymbol", () => {
  it.each([
    ["ILS", "₪"],
    ["USD", "$"],
    ["EUR", "€"],
    ["CAD", "C$"],
    ["GBP", "£"],
    ["AUD", "A$"],
    ["CHF", "₣"],
    ["ARS", "$"],
    ["BRL", "R$"],
    ["ZAR", "R"],
    ["MXN", "$"],
    ["UAH", "₴"],
  ] as const)("looks up symbol for %j as %j", (code, symbol) => {
    expect(getCurrencySymbol(code)).toBe(symbol);
  });

  it("returns an empty string for missing codes", () => {
    expect(getCurrencySymbol(undefined)).toBe("");
    expect(getCurrencySymbol(null)).toBe("");
    expect(getCurrencySymbol("")).toBe("");
  });

  it("falls back to the raw code when the currency is unknown", () => {
    expect(getCurrencySymbol("JPY")).toBe("JPY");
    expect(getCurrencySymbol("XYZ")).toBe("XYZ");
  });
});
