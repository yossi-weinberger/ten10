import { describe, expect, it } from "vitest";
import { textIntakePayload } from "./text-intake-payload";

describe("textIntakePayload", () => {
  it("preserves date, amount, currency, and description from the base payload", () => {
    const payload = textIntakePayload(
      {
        date: "2026-03-15",
        amount: 42.5,
        currency: "ILS",
        description: "coffee",
        type: "expense",
      },
      { description: "קניתי קפה ב-42.5", amount: 42.5 },
    );

    expect(payload).toMatchObject({
      date: "2026-03-15",
      amount: 42.5,
      currency: "ILS",
      description: "coffee",
      type: "expense",
      original_description: "קניתי קפה ב-42.5",
      extracted_amount: 42.5,
    });
    expect(payload).not.toHaveProperty("duplicate_choice");
    expect(payload).not.toHaveProperty("duplicate_candidate_ids");
    expect(payload).not.toHaveProperty("intent_confidence");
  });

  it("keeps converted amount fields distinct from the extracted amount", () => {
    const payload = textIntakePayload(
      {
        date: "2026-01-02",
        amount: 360,
        currency: "ILS",
        original_amount: 100,
        original_currency: "USD",
        description: "hotel",
      },
      { description: "hotel 100 dollars", amount: 95 },
    );

    expect(payload.amount).toBe(360);
    expect(payload.original_amount).toBe(100);
    expect(payload.original_currency).toBe("USD");
    expect(payload.extracted_amount).toBe(95);
    expect(payload.original_description).toBe("hotel 100 dollars");
  });

  it("attaches a saved_anyway duplicate choice with candidate ids", () => {
    const payload = textIntakePayload(
      { amount: 20, currency: "GBP", description: "taxi" },
      { description: "taxi £20", amount: 20 },
      { choice: "saved_anyway", candidateIds: ["tx-1", "tx-2"] },
    );

    expect(payload.duplicate_choice).toBe("saved_anyway");
    expect(payload.duplicate_candidate_ids).toEqual(["tx-1", "tx-2"]);
  });

  it("attaches a same_event duplicate choice and allows an empty candidate list", () => {
    const payload = textIntakePayload(
      { amount: 10, currency: "EUR", description: "tip" },
      { description: "tip", amount: 10 },
      { choice: "same_event", candidateIds: [] },
    );

    expect(payload.duplicate_choice).toBe("same_event");
    expect(payload.duplicate_candidate_ids).toEqual([]);
  });

  it("omits duplicate fields when duplicate is undefined", () => {
    const payload = textIntakePayload(
      { amount: 5, currency: "ILS", description: "bread" },
      { description: "bread", amount: 5 },
      undefined,
    );

    expect(payload).not.toHaveProperty("duplicate_choice");
    expect(payload).not.toHaveProperty("duplicate_candidate_ids");
  });

  it("keeps a numeric intent confidence including zero", () => {
    const withValue = textIntakePayload(
      { amount: 1, currency: "ILS", description: "x" },
      { description: "x", amount: 1 },
      undefined,
      0.55,
    );
    const withZero = textIntakePayload(
      { amount: 1, currency: "ILS", description: "x" },
      { description: "x", amount: 1 },
      undefined,
      0,
    );

    expect(withValue.intent_confidence).toBe(0.55);
    expect(withZero.intent_confidence).toBe(0);
  });

  it("skips intent confidence when null or undefined", () => {
    const withNull = textIntakePayload(
      { amount: 1, currency: "ILS", description: "x" },
      { description: "x", amount: 1 },
      undefined,
      null,
    );
    const withUndefined = textIntakePayload(
      { amount: 1, currency: "ILS", description: "x" },
      { description: "x", amount: 1 },
    );

    expect(withNull).not.toHaveProperty("intent_confidence");
    expect(withUndefined).not.toHaveProperty("intent_confidence");
  });

  it("preserves nullable optional draft fields without inventing values", () => {
    const payload = textIntakePayload(
      {
        date: "2026-12-01",
        amount: 80,
        currency: "USD",
        description: "books",
        category: null,
        payment_method: null,
        recipient: null,
        original_amount: null,
        original_currency: null,
      },
      { description: "bought books", amount: 80 },
    );

    expect(payload.category).toBeNull();
    expect(payload.payment_method).toBeNull();
    expect(payload.recipient).toBeNull();
    expect(payload.original_amount).toBeNull();
    expect(payload.original_currency).toBeNull();
    expect(payload.date).toBe("2026-12-01");
    expect(payload.currency).toBe("USD");
    expect(payload.description).toBe("books");
  });
});
