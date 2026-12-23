import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, aiCallsAllowed } = vi.hoisted(() => ({
  invoke: vi.fn(),
  aiCallsAllowed: vi.fn(() => true),
}));

vi.mock("@/lib/supabaseClient", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/lib/ai/flags", () => ({ aiCallsAllowed }));

import { rankDuplicateCandidates } from "./rank-duplicates";

const input = {
  type: "expense",
  date: "2026-03-15",
  amount: 42.5,
  currency: "ILS",
  description: "מאפים",
};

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

beforeEach(() => {
  invoke.mockReset();
  aiCallsAllowed.mockReset();
  aiCallsAllowed.mockReturnValue(true);
});

describe("rankDuplicateCandidates", () => {
  it("returns finite scored rows in edge order and keeps probability ties stable", async () => {
    invoke.mockResolvedValue({
      data: {
        ranked: true,
        scores: [
          { id: "a", probability: 0.4 },
          { id: "b", probability: 0.9 },
          { id: "c", probability: 0.4 },
          { id: "d", probability: 0.4 },
        ],
      },
      error: null,
    });

    const ranked = await rankDuplicateCandidates(input);

    expect(ranked).toEqual([
      { id: "a", probability: 0.4 },
      { id: "b", probability: 0.9 },
      { id: "c", probability: 0.4 },
      { id: "d", probability: 0.4 },
    ]);
    expect(invoke).toHaveBeenCalledWith("ai-rank-duplicates", { body: input });
  });

  it("drops malformed score rows while keeping valid neighbors", async () => {
    invoke.mockResolvedValue({
      data: {
        ranked: true,
        scores: [
          { id: "keep", probability: 0.7 },
          null,
          { id: "no-prob" },
          { probability: 0.5 },
          { id: "nan", probability: Number.NaN },
          { id: "inf", probability: Number.POSITIVE_INFINITY },
          "skip",
          { id: "also", probability: 0 },
        ],
      },
      error: null,
    });

    await expect(rankDuplicateCandidates(input)).resolves.toEqual([
      { id: "keep", probability: 0.7 },
      { id: "also", probability: 0 },
    ]);
  });

  it("returns an empty list when the edge ranked with no scores", async () => {
    invoke.mockResolvedValue({ data: { ranked: true, scores: [] }, error: null });

    await expect(rankDuplicateCandidates(input)).resolves.toEqual([]);
  });

  it("returns null when AI calls are disabled", async () => {
    aiCallsAllowed.mockReturnValue(false);

    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("returns null for invoke errors and malformed payloads", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: null, error: null });
    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: "nope", error: null });
    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: { ranked: false, scores: [{ id: "a", probability: 1 }] }, error: null });
    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: { ranked: true, scores: { id: "a" } }, error: null });
    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();

    invoke.mockResolvedValueOnce({ data: { scores: [{ id: "a", probability: 1 }] }, error: null });
    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();
  });

  it("returns null when beta consent is required", async () => {
    invoke.mockResolvedValue({ data: null, error: consentError() });

    await expect(rankDuplicateCandidates(input)).resolves.toBeNull();
  });
});
