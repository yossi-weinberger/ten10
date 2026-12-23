import { describe, expect, it } from "vitest";
import {
  INTAKE_INTENTS,
  halachaNamespace,
  periodLabel,
  typesForFamily,
} from "./classify-intake";
import { INTAKE_INTENTS as SHARED_INTAKE_INTENTS } from "../../../supabase/functions/_shared/ai/intent.ts";
import { halachaNamespace as sharedHalachaNamespace } from "../../../supabase/functions/_shared/ai/halacha-page.ts";
import {
  periodLabel as sharedPeriodLabel,
  typesForFamily as sharedTypesForFamily,
} from "../../../supabase/functions/_shared/ai/data-question.ts";

describe("classify-intake re-exports", () => {
  it("exposes the closed intake intent list from the shared module", () => {
    expect(INTAKE_INTENTS).toBe(SHARED_INTAKE_INTENTS);
    expect([...INTAKE_INTENTS]).toEqual([
      "add_transaction",
      "create_rule",
      "create_recurring",
      "ask_data",
      "find_duplicates",
      "help",
      "inspiration",
      "domain_adjacent",
      "out_of_scope",
    ]);
  });

  it("maps published halacha page ids and rejects unknown ones", () => {
    expect(halachaNamespace).toBe(sharedHalachaNamespace);
    expect(halachaNamespace("expenses")).toBe("halacha-expenses");
    expect(halachaNamespace("chomesh")).toBe("halacha-chomesh");
    expect(halachaNamespace("income")).toBe("halacha-income");
    expect(halachaNamespace("tithes")).toBe("halacha-tithes");
    expect(halachaNamespace("unknown")).toBeNull();
    expect(halachaNamespace("")).toBeNull();
  });

  it("lists transaction types for each question family", () => {
    expect(typesForFamily).toBe(sharedTypesForFamily);
    expect(typesForFamily("donation")).toEqual(["donation", "non_tithe_donation"]);
    expect(typesForFamily("income")).toEqual(["income", "exempt-income"]);
    expect(typesForFamily("expense")).toEqual(["expense", "recognized-expense"]);
  });

  it("labels a civil year as the year number", () => {
    expect(periodLabel).toBe(sharedPeriodLabel);
    expect(periodLabel({
      year: 2026,
      month: null,
      from: "2026-01-01",
      to: "2026-12-31",
    })).toBe("2026");
  });

  it("labels a gregorian month in Hebrew by default and in English when asked", () => {
    const question = {
      year: 2026,
      month: 10,
      from: "2026-10-01",
      to: "2026-10-31",
    };
    expect(periodLabel(question)).toMatch(/2026/);
    expect(periodLabel(question, "gregorian", "en")).toMatch(/October/);
  });

  it("labels a custom gregorian span with day.month.year bounds", () => {
    expect(periodLabel({
      year: 2026,
      month: null,
      from: "2026-03-15",
      to: "2026-04-20",
    }, "gregorian", "en")).toBe("15.3.2026–20.4.2026");
  });
});
