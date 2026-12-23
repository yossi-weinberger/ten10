import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, aiCallsAllowed, claimBetaConsentRequired } = vi.hoisted(() => ({
  invoke: vi.fn(),
  aiCallsAllowed: vi.fn(() => true),
  claimBetaConsentRequired: vi.fn(async (_error: unknown, _data: unknown) => false),
}));

vi.mock("@/lib/supabaseClient", () => ({
  supabase: { functions: { invoke } },
}));

vi.mock("@/lib/ai/flags", () => ({
  aiCallsAllowed: () => aiCallsAllowed(),
}));

vi.mock("@/lib/ai/beta-consent-required", () => ({
  claimBetaConsentRequired: (error: unknown, data: unknown) => claimBetaConsentRequired(error, data),
}));

import { splitItems } from "./split-items";

beforeEach(() => {
  invoke.mockReset();
  aiCallsAllowed.mockReset();
  claimBetaConsentRequired.mockReset();
  aiCallsAllowed.mockReturnValue(true);
  claimBetaConsentRequired.mockResolvedValue(false);
});

describe("splitItems", () => {
  it("returns UNAVAILABLE without calling the edge function when AI calls are blocked", async () => {
    aiCallsAllowed.mockReturnValue(false);

    await expect(splitItems("coffee 12", "2026-11-09")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("sends required fields and omits empty optional request fields", async () => {
    invoke.mockResolvedValue({ data: { route: "list", usage_id: "u-1" }, error: null });

    await splitItems("bread 10", "2026-03-01", {
      timeZone: "Asia/Jerusalem",
      receivedAt: "2026-03-01T10:00:00+02:00",
      defaultCurrency: "ILS",
      calendar: "hebrew",
    });

    expect(invoke).toHaveBeenCalledWith("ai-split-items", {
      body: {
        text: "bread 10",
        today: "2026-03-01",
        timeZone: "Asia/Jerusalem",
        receivedAt: "2026-03-01T10:00:00+02:00",
        defaultCurrency: "ILS",
        calendar: "hebrew",
      },
    });
  });

  it("includes context, cardEvidence, and turn only when provided", async () => {
    invoke.mockResolvedValue({ data: { route: "list" }, error: null });

    await splitItems("more", "2026-03-02", {
      context: "earlier turns",
      cardEvidence: "amount 50",
      turn: "turn-9",
    });

    expect(invoke.mock.calls[0][1].body).toMatchObject({
      context: "earlier turns",
      cardEvidence: "amount 50",
      turn: "turn-9",
    });
  });

  it("maps beta consent onto BETA_CONSENT", async () => {
    invoke.mockResolvedValue({ data: { code: "beta_consent_required" }, error: null });
    claimBetaConsentRequired.mockResolvedValue(true);

    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "BETA_CONSENT",
    });
  });

  it("maps a usage limit response onto LIMIT", async () => {
    invoke.mockResolvedValue({
      data: { reason: "daily_limit", resets_at: "2026-03-02T00:00:00Z" },
      error: null,
    });

    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "LIMIT",
      limit: { kind: "daily_limit", resetsAt: "2026-03-02T00:00:00Z" },
    });
  });

  it("treats invoke errors, missing data, and unavailable reasons as UNAVAILABLE", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });

    invoke.mockResolvedValueOnce({ data: "not-an-object", error: null });
    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });

    invoke.mockResolvedValueOnce({ data: { reason: "unavailable" }, error: null });
    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });

    invoke.mockResolvedValueOnce({ data: { reason: "not_allowed" }, error: null });
    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });
  });

  it("returns list and unreadable routes with usage and card flags", async () => {
    invoke.mockResolvedValueOnce({
      data: { route: "list", usage_id: "usage-list", continues: true, discards: false },
      error: null,
    });
    await expect(splitItems("list please", "2026-03-01")).resolves.toEqual({
      ok: true,
      route: "list",
      usageId: "usage-list",
      continues: true,
      discards: false,
    });

    invoke.mockResolvedValueOnce({
      data: { route: "unreadable", continues: false, discards: true },
      error: null,
    });
    await expect(splitItems("???", "2026-03-01")).resolves.toEqual({
      ok: true,
      route: "unreadable",
      usageId: null,
      continues: false,
      discards: true,
    });
  });

  it("parses a several route with items, found, dropped, rule, and question", async () => {
    const items = [
      {
        description: "rent",
        amount: 3000,
        currency: "ILS",
        date: "2026-03-01",
        checkDate: false,
        checkAmount: false,
        typeHint: "expense",
        typeQuestion: null,
        requestedRate: null,
        paymentMethod: null,
        category: null,
        ruleId: null,
        ruleName: null,
        recurrence: null,
        unsupportedFrequency: false,
      },
    ];
    const rule = { id: "rule-1", name: "rent" };
    const question = { kind: "type", options: ["expense", "donation"] };

    invoke.mockResolvedValue({
      data: {
        route: "several",
        items,
        found: 2,
        dropped: 1,
        rule,
        question,
        usage_id: "usage-several",
        continues: true,
        discards: true,
      },
      error: null,
    });

    await expect(splitItems("rent and more", "2026-03-01")).resolves.toEqual({
      ok: true,
      route: "several",
      items,
      found: 2,
      dropped: 1,
      rule,
      question,
      usageId: "usage-several",
      continues: true,
      discards: true,
    });
  });

  it("defaults found to items length and dropped to 0 when omitted", async () => {
    const items = [{ description: "milk", amount: 12 }];
    invoke.mockResolvedValue({
      data: { route: "several", items, rule: "bad", question: 3, usage_id: 99 },
      error: null,
    });

    const result = await splitItems("milk 12", "2026-03-01");
    expect(result).toEqual({
      ok: true,
      route: "several",
      items,
      found: 1,
      dropped: 0,
      rule: null,
      question: null,
      usageId: null,
      continues: false,
      discards: false,
    });
  });

  it("rejects a several route without an items array", async () => {
    invoke.mockResolvedValue({
      data: { route: "several", items: null },
      error: null,
    });

    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });
  });

  it("rejects an unknown route shape", async () => {
    invoke.mockResolvedValue({
      data: { route: "mystery" },
      error: null,
    });

    await expect(splitItems("x", "2026-03-01")).resolves.toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });
  });
});
