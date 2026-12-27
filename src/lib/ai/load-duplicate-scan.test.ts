import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, aiCallsAllowed } = vi.hoisted(() => ({
  rpc: vi.fn(),
  aiCallsAllowed: vi.fn(() => true),
}));

vi.mock("@/lib/supabaseClient", () => ({
  supabase: { rpc },
}));

vi.mock("@/lib/ai/flags", () => ({
  aiCallsAllowed: () => aiCallsAllowed(),
}));

import { dismissDuplicatePair, loadDuplicateScan } from "./load-duplicate-scan";

const left = {
  id: "tx-a",
  date: "2026-10-19",
  amount: 15,
  currency: "ILS",
  description: "bakery",
};
const right = {
  id: "tx-b",
  date: "2026-10-18",
  amount: "12.5",
  currency: "ILS",
  description: null,
};

describe("dismissDuplicatePair", () => {
  beforeEach(() => {
    rpc.mockReset();
    aiCallsAllowed.mockReset();
    aiCallsAllowed.mockReturnValue(true);
  });

  it("returns false without calling rpc when AI calls are blocked", async () => {
    aiCallsAllowed.mockReturnValue(false);

    await expect(dismissDuplicatePair("tx-a", "tx-b")).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("dismisses a pair through the rpc and reports success", async () => {
    rpc.mockResolvedValue({ data: null, error: null });

    await expect(dismissDuplicatePair("tx-a", "tx-b")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("dismiss_ai_duplicate_pair", {
      p_a: "tx-a",
      p_b: "tx-b",
    });
  });

  it("reports rpc errors as failure", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "denied" } });

    await expect(dismissDuplicatePair("tx-a", "tx-b")).resolves.toBe(false);
  });
});

describe("loadDuplicateScan", () => {
  beforeEach(() => {
    rpc.mockReset();
    aiCallsAllowed.mockReset();
    aiCallsAllowed.mockReturnValue(true);
  });

  it("returns FAILED without calling rpc when AI calls are blocked", async () => {
    aiCallsAllowed.mockReturnValue(false);

    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("loads pairs, coerces numeric amounts, and fills missing side fields", async () => {
    rpc.mockResolvedValue({
      data: {
        count: 1,
        pairs: [{ left, right }],
      },
      error: null,
    });

    await expect(loadDuplicateScan()).resolves.toEqual({
      ok: true,
      count: 1,
      pairs: [
        {
          left: {
            id: "tx-a",
            date: "2026-10-19",
            amount: 15,
            currency: "ILS",
            type: "",
            description: "bakery",
          },
          right: {
            id: "tx-b",
            date: "2026-10-18",
            amount: 12.5,
            currency: "ILS",
            type: "",
            description: "",
          },
        },
      ],
    });
    expect(rpc).toHaveBeenCalledWith("list_ai_saved_duplicate_pairs");
  });

  it("keeps the reported count even when some pairs are dropped", async () => {
    rpc.mockResolvedValue({
      data: {
        count: "2",
        pairs: [
          { left, right },
          { left: { id: "broken" }, right },
          null,
          "skip",
        ],
      },
      error: null,
    });

    const result = await loadDuplicateScan();
    expect(result).toEqual({
      ok: true,
      count: 2,
      pairs: [
        {
          left: {
            id: "tx-a",
            date: "2026-10-19",
            amount: 15,
            currency: "ILS",
            type: "",
            description: "bakery",
          },
          right: {
            id: "tx-b",
            date: "2026-10-18",
            amount: 12.5,
            currency: "ILS",
            type: "",
            description: "",
          },
        },
      ],
    });
  });

  it("fails when the rpc errors or returns a non-object body", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });

    rpc.mockResolvedValue({ data: null, error: null });
    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });

    rpc.mockResolvedValue({ data: "not-an-object", error: null });
    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });
  });

  it("fails when count is missing or non-finite, or pairs is not an array", async () => {
    rpc.mockResolvedValue({ data: { count: Number.NaN, pairs: [] }, error: null });
    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });

    rpc.mockResolvedValue({ data: { pairs: [] }, error: null });
    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });

    rpc.mockResolvedValue({ data: { count: 0, pairs: { left, right } }, error: null });
    await expect(loadDuplicateScan()).resolves.toEqual({ ok: false, reason: "FAILED" });
  });

  it("drops sides with a non-string id or date, or a non-finite amount", async () => {
    rpc.mockResolvedValue({
      data: {
        count: 3,
        pairs: [
          { left: { ...left, id: 1 }, right },
          { left: { ...left, date: null }, right },
          { left: { ...left, amount: "nope" }, right },
          { left, right: null },
        ],
      },
      error: null,
    });

    await expect(loadDuplicateScan()).resolves.toEqual({
      ok: true,
      count: 3,
      pairs: [],
    });
  });

  it("defaults a missing currency string and accepts a zero amount", async () => {
    rpc.mockResolvedValue({
      data: {
        count: 1,
        pairs: [
          {
            left: { id: "z", date: "2026-01-01", amount: 0 },
            right: { id: "y", date: "2026-01-02", amount: 0, currency: 12 },
          },
        ],
      },
      error: null,
    });

    await expect(loadDuplicateScan()).resolves.toEqual({
      ok: true,
      count: 1,
      pairs: [
        {
          left: {
            id: "z",
            date: "2026-01-01",
            amount: 0,
            currency: "",
            type: "",
            description: "",
          },
          right: {
            id: "y",
            date: "2026-01-02",
            amount: 0,
            currency: "",
            type: "",
            description: "",
          },
        },
      ],
    });
  });
});
