import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, aiCallsAllowed } = vi.hoisted(() => ({
  invoke: vi.fn(),
  aiCallsAllowed: vi.fn(() => true),
}));

vi.mock("@/lib/supabaseClient", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/lib/ai/flags", () => ({ aiCallsAllowed }));

import { readQuestionSlots } from "./read-question";

function consentError(): { context: Response } {
  return {
    context: new Response(JSON.stringify({
      error: "beta_consent_required",
      code: "beta_consent_required",
    }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    }),
  };
}

const slotsPayload = {
  family: "donation",
  measure: "sum",
  recipient: "  כולל  ",
  category: "charity",
  paymentMethod: "cash",
  measurement_id: "m-1",
  period: { kind: "span", from: "2026-01-01", to: "2026-12-31" },
  name_text: "  tithe total  ",
  subject: "transactions",
};

beforeEach(() => {
  invoke.mockReset();
  aiCallsAllowed.mockReset();
  aiCallsAllowed.mockReturnValue(true);
});

describe("readQuestionSlots", () => {
  it("maps a full edge payload onto trimmed slots", async () => {
    invoke.mockResolvedValue({ data: slotsPayload, error: null });

    await expect(readQuestionSlots("כמה נתתי השנה?", {
      calendar: "hebrew",
      today: "2026-03-15",
      context: "prior turn",
      turn: "turn-1",
    })).resolves.toEqual({
      family: "donation",
      measure: "sum",
      recipient: "כולל",
      category: "charity",
      paymentMethod: "cash",
      measurementId: "m-1",
      period: { kind: "span", from: "2026-01-01", to: "2026-12-31" },
      nameText: "tithe total",
      subject: "transactions",
    });

    expect(invoke).toHaveBeenCalledWith("ai-read-question", {
      body: {
        text: "כמה נתתי השנה?",
        calendar: "hebrew",
        today: "2026-03-15",
        context: "prior turn",
        turn: "turn-1",
      },
    });
  });

  it("keeps an all-time period and omits empty context or turn", async () => {
    invoke.mockResolvedValue({
      data: {
        ...slotsPayload,
        period: { kind: "all" },
        paymentMethod: "credit_card",
      },
      error: null,
    });

    await expect(readQuestionSlots("סך הכל")).resolves.toMatchObject({
      period: { kind: "all" },
      paymentMethod: "credit_card",
    });
    expect(invoke).toHaveBeenCalledWith("ai-read-question", {
      body: { text: "סך הכל", calendar: undefined, today: undefined },
    });
  });

  it("returns null when AI calls are disabled", async () => {
    aiCallsAllowed.mockReturnValue(false);

    await expect(readQuestionSlots("שאלה")).resolves.toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("returns null for invoke errors, empty bodies, and unavailable reason", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(readQuestionSlots("x")).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: "not-an-object", error: null });
    await expect(readQuestionSlots("x")).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: { reason: "unavailable", family: "donation" }, error: null });
    await expect(readQuestionSlots("x")).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: { measure: "sum" }, error: null });
    await expect(readQuestionSlots("x")).resolves.toBeNull();
  });

  it("returns limit info when the edge hits a usage limit", async () => {
    invoke.mockResolvedValue({
      data: { reason: "daily_limit", resets_at: "2026-03-16T00:00:00.000Z" },
      error: null,
    });

    await expect(readQuestionSlots("שאלה")).resolves.toEqual({
      limit: { kind: "daily_limit", resetsAt: "2026-03-16T00:00:00.000Z" },
    });
  });

  it("maps a beta consent edge error onto the consent flag", async () => {
    invoke.mockResolvedValue({ data: null, error: consentError() });

    await expect(readQuestionSlots("שאלה")).resolves.toEqual({ betaConsentRequired: true });
  });

  it("drops unknown payment methods and malformed periods", async () => {
    invoke.mockResolvedValue({
      data: {
        family: "expense",
        measure: "average",
        recipient: null,
        category: "  ",
        paymentMethod: "crypto",
        measurement_id: 12,
        period: { kind: "span", from: "2026-01-01" },
        name_text: null,
        subject: "pets",
      },
      error: null,
    });

    await expect(readQuestionSlots("שאלה")).resolves.toEqual({
      family: "expense",
      measure: "average",
      recipient: null,
      category: null,
      paymentMethod: null,
      measurementId: null,
      period: null,
      nameText: null,
      subject: null,
    });
  });

  it("nulls closed-set fields outside the allowed values", async () => {
    invoke.mockResolvedValue({
      data: {
        family: "gift",
        measure: "median",
        recipient: "אמא",
        category: "food",
        paymentMethod: "bit_paybox",
        subject: "standing_orders",
      },
      error: null,
    });

    await expect(readQuestionSlots("שאלה")).resolves.toMatchObject({
      family: null,
      measure: null,
      paymentMethod: "bit_paybox",
      subject: "standing_orders",
      recipient: "אמא",
      category: "food",
    });
  });
});
