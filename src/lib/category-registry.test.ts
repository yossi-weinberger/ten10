import { beforeAll, describe, expect, it, vi } from "vitest";

const SYNTHETIC_LABELS = {
  he: {
    income: {
      salary: "משכורת",
      business: "עסק",
      freelance: "עבודה עצמאית",
      investment: "השקעות",
      allowance: "קצבאות",
      gift: "מתנה",
      other: "אחר",
    },
    expense: {
      food: "מזון",
      transportation: "תחבורה",
      housing: "דיור",
      utilities: "שירותים",
      healthcare: "בריאות",
      education: "חינוך",
      leisure: "פנאי",
      shopping: "קניות",
      other: "אחר",
    },
  },
  en: {
    income: {
      salary: "Salary",
      business: "Business",
      freelance: "Freelance",
      investment: "Investment",
      allowance: "Allowance",
      gift: "Gift",
      other: "Other",
    },
    expense: {
      food: "Food",
      transportation: "Transportation",
      housing: "Housing",
      utilities: "Utilities",
      healthcare: "Healthcare",
      education: "Education",
      leisure: "Leisure",
      shopping: "Shopping",
      other: "Other",
    },
  },
} as const;

vi.mock("@/lib/i18n", () => ({
  default: {
    t: (key: string, options?: { lng?: string }) => {
      const match = /^transactionForm\.category\.(income|expense)\.([a-z_]+)$/.exec(
        key,
      );
      if (!match) return key;
      const type = match[1] as "income" | "expense";
      const categoryKey = match[2] as keyof (typeof SYNTHETIC_LABELS)["en"]["income"];
      const lang = options?.lng === "en" ? "en" : "he";
      const labels = SYNTHETIC_LABELS[lang][type] as Record<string, string>;
      return labels[categoryKey] ?? key;
    },
  },
}));

import {
  CATEGORY_KEYS_BY_TYPE,
  EXPENSE_CATEGORY_KEYS,
  INCOME_CATEGORY_KEYS,
  categoryBaseForType,
  categoryForTypeOrNull,
  formatCategory,
  isCategoryValidForType,
  isPredefinedCategory,
  normalizeCategoryValue,
} from "./category-registry";

describe("categoryBaseForType", () => {
  it.each([
    ["income", "income"],
    ["exempt-income", "income"],
    ["expense", "expense"],
    ["recognized-expense", "expense"],
  ] as const)("maps %j to %j", (type, expected) => {
    expect(categoryBaseForType(type)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "donation",
    "non_tithe_donation",
    "initial_balance",
    "unknown",
  ])("returns null for non-category type %j", (type) => {
    expect(categoryBaseForType(type)).toBeNull();
  });
});

describe("isCategoryValidForType / categoryForTypeOrNull", () => {
  it("treats empty/null categories as valid and nullifies them", () => {
    expect(isCategoryValidForType("income", null)).toBe(true);
    expect(isCategoryValidForType("expense", undefined)).toBe(true);
    expect(isCategoryValidForType("expense", "")).toBe(true);
    expect(categoryForTypeOrNull("income", null)).toBeNull();
    expect(categoryForTypeOrNull("income", "")).toBeNull();
  });

  it("rejects any category for types without a category family", () => {
    expect(isCategoryValidForType("donation", "salary")).toBe(false);
    expect(isCategoryValidForType("donation", "Custom")).toBe(false);
    expect(categoryForTypeOrNull("donation", "Custom")).toBeNull();
  });

  it("keeps predefined keys only within their family", () => {
    expect(isCategoryValidForType("expense", "food")).toBe(true);
    expect(categoryForTypeOrNull("expense", "food")).toBe("food");
    expect(isCategoryValidForType("income", "food")).toBe(false);
    expect(categoryForTypeOrNull("income", "food")).toBeNull();

    expect(isCategoryValidForType("income", "salary")).toBe(true);
    expect(isCategoryValidForType("recognized-expense", "salary")).toBe(false);
    expect(isCategoryValidForType("exempt-income", "salary")).toBe(true);
  });

  it("allows custom free-text categories for income and expense families", () => {
    expect(isCategoryValidForType("income", "Gym membership")).toBe(true);
    expect(categoryForTypeOrNull("expense", "Gym membership")).toBe(
      "Gym membership",
    );
  });
});

describe("isPredefinedCategory and key catalogs", () => {
  it("exposes stable income and expense key lists", () => {
    expect(INCOME_CATEGORY_KEYS).toEqual([
      "salary",
      "business",
      "freelance",
      "investment",
      "allowance",
      "gift",
      "other",
    ]);
    expect(EXPENSE_CATEGORY_KEYS).toEqual([
      "food",
      "transportation",
      "housing",
      "utilities",
      "healthcare",
      "education",
      "leisure",
      "shopping",
      "other",
    ]);
    expect(CATEGORY_KEYS_BY_TYPE.income).toBe(INCOME_CATEGORY_KEYS);
    expect(CATEGORY_KEYS_BY_TYPE.expense).toBe(EXPENSE_CATEGORY_KEYS);
  });

  it.each(["salary", "food", "other"])(
    "recognizes predefined key %j",
    (key) => {
      expect(isPredefinedCategory(key)).toBe(true);
    },
  );

  it.each([null, undefined, "", "Gym", "Salary"])(
    "rejects non-predefined value %j",
    (value) => {
      expect(isPredefinedCategory(value)).toBe(false);
    },
  );
});

describe("formatCategory", () => {
  it("returns the fallback for empty values", () => {
    expect(formatCategory("income", null, "en", "N/A")).toBe("N/A");
    expect(formatCategory("expense", "", "he")).toBe("");
    expect(formatCategory(undefined, undefined, "en", "fallback")).toBe(
      "fallback",
    );
  });

  it("returns custom categories unchanged", () => {
    expect(formatCategory("income", "Side hustle", "en")).toBe("Side hustle");
  });

  it("translates predefined keys for the requested language and base type", () => {
    expect(formatCategory("income", "salary", "en")).toBe("Salary");
    expect(formatCategory("income", "salary", "he")).toBe("משכורת");
    expect(formatCategory("expense", "food", "en")).toBe("Food");
    expect(formatCategory("expense", "food", "he")).toBe("מזון");
  });

  it("falls back to the other family when base type does not contain the key", () => {
    expect(formatCategory("income", "food", "en")).toBe("Food");
    expect(formatCategory("expense", "salary", "he")).toBe("משכורת");
  });

  it("tries both families when base type is missing", () => {
    expect(formatCategory(null, "salary", "en")).toBe("Salary");
    expect(formatCategory(undefined, "food", "he")).toBe("מזון");
  });
});

describe("normalizeCategoryValue", () => {
  beforeAll(() => {
    // Warm the lazy normalization map once with synthetic i18n labels.
    expect(normalizeCategoryValue("Salary")).toBe("salary");
  });

  it("returns null for empty input", () => {
    expect(normalizeCategoryValue(null)).toBeNull();
    expect(normalizeCategoryValue(undefined)).toBeNull();
    expect(normalizeCategoryValue("")).toBeNull();
  });

  it("keeps already-canonical predefined keys", () => {
    expect(normalizeCategoryValue("salary")).toBe("salary");
    expect(normalizeCategoryValue("food")).toBe("food");
  });

  it("maps English and Hebrew labels back to stable keys", () => {
    expect(normalizeCategoryValue("Salary")).toBe("salary");
    expect(normalizeCategoryValue("food".toUpperCase())).toBe("food");
    expect(normalizeCategoryValue("  Transportation  ")).toBe("transportation");
    expect(normalizeCategoryValue("משכורת")).toBe("salary");
    expect(normalizeCategoryValue(" מזון ")).toBe("food");
  });

  it("is case-insensitive for localized labels", () => {
    expect(normalizeCategoryValue("SALARY")).toBe("salary");
    expect(normalizeCategoryValue("leisure")).toBe("leisure");
  });

  it("returns unknown custom values unchanged", () => {
    expect(normalizeCategoryValue("Custom gym")).toBe("Custom gym");
    expect(normalizeCategoryValue("  Custom gym  ")).toBe("  Custom gym  ");
  });
});
