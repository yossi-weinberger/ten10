import { describe, expect, it } from "vitest";
import {
  createContactDevFormSchema,
  createContactRabbiFormSchema,
  createRecurringEditSchema,
  createTransactionFormSchema,
} from "./schemas";
import { MIN_TRANSACTION_DATE } from "./utils/transaction-date";

const t = (key: string) => key;

function validTransaction(overrides: Record<string, unknown> = {}) {
  return {
    amount: 100,
    currency: "ILS",
    date: "2026-09-12",
    type: "income",
    isExempt: false,
    isRecognized: false,
    isFromPersonalFunds: false,
    ...overrides,
  };
}

function validRecurringEdit(overrides: Record<string, unknown> = {}) {
  return {
    amount: 50,
    currency: "USD",
    status: "active",
    calendar_type: "gregorian",
    day_of_month: 15,
    total_occurrences: 12,
    ...overrides,
  };
}

function issueMessages(result: { success: false; error: { issues: Array<{ message: string; path: PropertyKey[] }> } }) {
  return result.error.issues.map((issue) => issue.message);
}

function hasPath(
  result: { success: false; error: { issues: Array<{ path: PropertyKey[] }> } },
  path: string,
) {
  return result.error.issues.some((issue) => issue.path.includes(path));
}

describe("createTransactionFormSchema", () => {
  const schema = createTransactionFormSchema(t as never);

  it("accepts a minimal valid income transaction", () => {
    const result = schema.safeParse(validTransaction());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.amount).toBe(100);
      expect(result.data.currency).toBe("ILS");
      expect(result.data.isExempt).toBe(false);
      expect(result.data.isRecognized).toBe(false);
      expect(result.data.isFromPersonalFunds).toBe(false);
    }
  });

  it("applies boolean defaults when flags are omitted", () => {
    const withoutFlags = {
      amount: 100,
      currency: "ILS",
      date: "2026-09-12",
      type: "income",
    };
    const result = schema.safeParse(withoutFlags);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isExempt).toBe(false);
      expect(result.data.isRecognized).toBe(false);
      expect(result.data.isFromPersonalFunds).toBe(false);
    }
  });

  describe("amount", () => {
    it("coerces numeric strings", () => {
      const result = schema.safeParse(validTransaction({ amount: "42.5" }));
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.amount).toBe(42.5);
    });

    it.each([0, -1, -0.01])("rejects non-positive amount %j", (amount) => {
      const result = schema.safeParse(validTransaction({ amount }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.amount.positive",
        );
      }
    });

    it("rejects non-numeric amount", () => {
      const result = schema.safeParse(validTransaction({ amount: "abc" }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(hasPath(result, "amount")).toBe(true);
      }
    });
  });

  describe("currency", () => {
    it.each([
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
    ])("accepts supported currency %j", (currency) => {
      const result = schema.safeParse(validTransaction({ currency }));
      expect(result.success).toBe(true);
    });

    it("rejects unsupported currency", () => {
      const result = schema.safeParse(validTransaction({ currency: "JPY" }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.currency.required",
        );
      }
    });
  });

  describe("date", () => {
    it("accepts the minimum allowed date", () => {
      const result = schema.safeParse(
        validTransaction({ date: MIN_TRANSACTION_DATE }),
      );
      expect(result.success).toBe(true);
    });

    it("rejects empty date", () => {
      const result = schema.safeParse(validTransaction({ date: "" }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.date.required",
        );
      }
    });

    it("rejects unparseable date", () => {
      const result = schema.safeParse(validTransaction({ date: "not-a-date" }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.date.invalid",
        );
      }
    });

    it("rejects dates before the minimum", () => {
      const result = schema.safeParse(validTransaction({ date: "1999-12-31" }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.date.min",
        );
      }
    });
  });

  describe("optional string fields", () => {
    it("accepts null/undefined description, category, recipient, and payment_method", () => {
      const result = schema.safeParse(
        validTransaction({
          description: null,
          category: null,
          recipient: null,
          payment_method: null,
        }),
      );
      expect(result.success).toBe(true);
    });

    it("rejects description longer than 100 characters", () => {
      const result = schema.safeParse(
        validTransaction({ description: "x".repeat(101) }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.description.maxLength",
        );
      }
    });

    it("rejects category longer than 50 characters", () => {
      const result = schema.safeParse(
        validTransaction({ category: "c".repeat(51) }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.category.maxLength",
        );
      }
    });

    it("rejects recipient longer than 50 characters", () => {
      const result = schema.safeParse(
        validTransaction({ recipient: "r".repeat(51) }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.recipient.maxLength",
        );
      }
    });

    it("rejects payment_method longer than 50 characters", () => {
      const result = schema.safeParse(
        validTransaction({ payment_method: "p".repeat(51) }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.paymentMethod.maxLength",
        );
      }
    });

    it("accepts boundary lengths for optional strings", () => {
      const result = schema.safeParse(
        validTransaction({
          description: "d".repeat(100),
          category: "c".repeat(50),
          recipient: "r".repeat(50),
          payment_method: "p".repeat(50),
        }),
      );
      expect(result.success).toBe(true);
    });
  });

  describe("type", () => {
    it.each([
      "income",
      "expense",
      "donation",
      "exempt-income",
      "recognized-expense",
      "non_tithe_donation",
      "initial_balance",
    ])("accepts transaction type %j", (type) => {
      const result = schema.safeParse(validTransaction({ type }));
      expect(result.success).toBe(true);
    });

    it("rejects unknown type", () => {
      const result = schema.safeParse(validTransaction({ type: "refund" }));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.type.required",
        );
      }
    });
  });

  describe("chomesh refinements", () => {
    it("rejects chomesh on exempt income", () => {
      const result = schema.safeParse(
        validTransaction({
          type: "income",
          isExempt: true,
          is_chomesh: true,
        }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.chomesh.notForExempt",
        );
        expect(hasPath(result, "is_chomesh")).toBe(true);
      }
    });

    it.each(["income", "donation", "expense", "recognized-expense"])(
      "allows chomesh for type %j",
      (type) => {
        const result = schema.safeParse(
          validTransaction({
            type,
            is_chomesh: true,
            isExempt: false,
            isFromPersonalFunds: false,
          }),
        );
        expect(result.success).toBe(true);
      },
    );

    it.each(["exempt-income", "non_tithe_donation", "initial_balance"])(
      "rejects chomesh for invalid type %j",
      (type) => {
        const result = schema.safeParse(
          validTransaction({ type, is_chomesh: true }),
        );
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(issueMessages(result)).toContain(
            "transactions:transactionForm.validation.chomesh.invalidType",
          );
        }
      },
    );

    it("rejects chomesh together with personal funds on donations", () => {
      const result = schema.safeParse(
        validTransaction({
          type: "donation",
          is_chomesh: true,
          isFromPersonalFunds: true,
        }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.chomesh.notWithPersonalFunds",
        );
      }
    });
  });

  describe("recurring refinements", () => {
    it("requires frequency when is_recurring is true", () => {
      const result = schema.safeParse(
        validTransaction({ is_recurring: true, frequency: undefined }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.recurring.frequency.required",
        );
        expect(hasPath(result, "frequency")).toBe(true);
      }
    });

    it("requires day_of_month for monthly recurring", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "monthly",
          recurring_day_of_month: undefined,
        }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.recurring.dayOfMonth.requiredForMonthly",
        );
      }
    });

    it("accepts monthly recurring with a day of month", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "monthly",
          recurring_day_of_month: 10,
          recurring_calendar_type: "gregorian",
        }),
      );
      expect(result.success).toBe(true);
    });

    it("rejects day_of_month when not recurring", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: false,
          recurring_day_of_month: 5,
        }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.recurring.dayOfMonth.onlyForRecurring",
        );
      }
    });

    it("treats empty string day_of_month as undefined", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "weekly",
          recurring_day_of_month: "",
        }),
      );
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.recurring_day_of_month).toBeUndefined();
      }
    });

    it.each([1, 31])("accepts gregorian day_of_month boundary %j", (day) => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "monthly",
          recurring_calendar_type: "gregorian",
          recurring_day_of_month: day,
        }),
      );
      expect(result.success).toBe(true);
    });

    it.each([0, 32, 1.5])("rejects invalid day_of_month %j", (day) => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "monthly",
          recurring_day_of_month: day,
        }),
      );
      expect(result.success).toBe(false);
    });

    it("rejects hebrew calendar day_of_month above 30", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "monthly",
          recurring_calendar_type: "hebrew",
          recurring_day_of_month: 31,
        }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.recurring.dayOfMonth.hebrewRange",
        );
        expect(hasPath(result, "recurring_day_of_month")).toBe(true);
      }
    });

    it("accepts hebrew calendar day_of_month of 30", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "monthly",
          recurring_calendar_type: "hebrew",
          recurring_day_of_month: 30,
        }),
      );
      expect(result.success).toBe(true);
    });

    it("treats empty total occurrences as undefined", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "yearly",
          recurringTotalCount: "",
        }),
      );
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.recurringTotalCount).toBeUndefined();
      }
    });

    it("rejects non-positive total occurrences", () => {
      const result = schema.safeParse(
        validTransaction({
          is_recurring: true,
          frequency: "daily",
          recurringTotalCount: 0,
        }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(issueMessages(result)).toContain(
          "transactions:transactionForm.validation.recurring.totalOccurrences.positive",
        );
      }
    });
  });

  describe("conversion fields", () => {
    it("accepts optional conversion metadata", () => {
      const result = schema.safeParse(
        validTransaction({
          original_amount: 10,
          original_currency: "USD",
          conversion_rate: 3.5,
          conversion_date: "2026-01-01",
          rate_source: "manual",
        }),
      );
      expect(result.success).toBe(true);
    });

    it("rejects invalid rate_source", () => {
      const result = schema.safeParse(
        validTransaction({ rate_source: "guess" }),
      );
      expect(result.success).toBe(false);
    });
  });
});

describe("createRecurringEditSchema", () => {
  const schema = createRecurringEditSchema(t as never);

  it("accepts a valid recurring edit payload", () => {
    const result = schema.safeParse(validRecurringEdit());
    expect(result.success).toBe(true);
  });

  it("requires status and calendar_type", () => {
    const result = schema.safeParse(
      validRecurringEdit({ status: undefined, calendar_type: undefined }),
    );
    expect(result.success).toBe(false);
  });

  it("rejects hebrew day_of_month above 30", () => {
    const result = schema.safeParse(
      validRecurringEdit({
        calendar_type: "hebrew",
        day_of_month: 31,
      }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(issueMessages(result)).toContain(
        "transactions:transactionForm.validation.recurring.dayOfMonth.hebrewRange",
      );
      expect(hasPath(result, "day_of_month")).toBe(true);
    }
  });

  it("allows null day_of_month and total_occurrences", () => {
    const result = schema.safeParse(
      validRecurringEdit({
        day_of_month: null,
        total_occurrences: null,
      }),
    );
    expect(result.success).toBe(true);
  });

  it("rejects category longer than 50 characters", () => {
    const result = schema.safeParse(
      validRecurringEdit({ category: "x".repeat(51) }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(issueMessages(result)).toContain(
        "transactions:transactionForm.validation.category.maxLength",
      );
    }
  });

  it("rejects non-positive amount", () => {
    const result = schema.safeParse(validRecurringEdit({ amount: -5 }));
    expect(result.success).toBe(false);
  });
});

describe("createContactRabbiFormSchema", () => {
  const schema = createContactRabbiFormSchema(t as never);

  it("accepts a valid contact payload", () => {
    const result = schema.safeParse({
      subject: "Hello there",
      body: "This body is long enough.",
      captchaToken: "token-abc",
    });
    expect(result.success).toBe(true);
  });

  it("rejects subject shorter than 5 characters", () => {
    const result = schema.safeParse({
      subject: "Hi",
      body: "This body is long enough.",
      captchaToken: "token",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(issueMessages(result)).toContain("contact:forms.subject.error");
    }
  });

  it("rejects body shorter than 20 characters", () => {
    const result = schema.safeParse({
      subject: "Hello",
      body: "too short",
      captchaToken: "token",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(issueMessages(result)).toContain("contact:forms.body.error");
    }
  });

  it("rejects empty captcha token", () => {
    const result = schema.safeParse({
      subject: "Hello",
      body: "This body is long enough.",
      captchaToken: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(issueMessages(result)).toContain("contact:forms.captcha.error");
    }
  });

  it("accepts optional File attachments", () => {
    const file = new File(["synthetic"], "note.txt", { type: "text/plain" });
    const result = schema.safeParse({
      subject: "Hello",
      body: "This body is long enough.",
      captchaToken: "token",
      attachments: [file],
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-File attachment entries", () => {
    const result = schema.safeParse({
      subject: "Hello",
      body: "This body is long enough.",
      captchaToken: "token",
      attachments: ["not-a-file"],
    });
    expect(result.success).toBe(false);
  });
});

describe("createContactDevFormSchema", () => {
  const schema = createContactDevFormSchema(t as never);

  it.each(["low", "med", "high"] as const)(
    "accepts severity %j",
    (severity) => {
      const result = schema.safeParse({
        subject: "Bug report",
        body: "Repro steps go here....",
        captchaToken: "token",
        severity,
      });
      expect(result.success).toBe(true);
    },
  );

  it("rejects missing or invalid severity", () => {
    const missing = schema.safeParse({
      subject: "Bug report",
      body: "Repro steps go here....",
      captchaToken: "token",
    });
    expect(missing.success).toBe(false);

    const invalid = schema.safeParse({
      subject: "Bug report",
      body: "Repro steps go here....",
      captchaToken: "token",
      severity: "critical",
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(issueMessages(invalid)).toContain("contact:forms.severity.error");
    }
  });
});
