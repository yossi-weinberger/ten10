import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RecurringTransaction } from "@/types/transaction";

const { fetchServerTitheBalance, fetchActiveRecurring } = vi.hoisted(() => ({
  fetchServerTitheBalance: vi.fn(),
  fetchActiveRecurring: vi.fn(),
}));

vi.mock("@/lib/data-layer/analytics.service", () => ({ fetchServerTitheBalance }));
vi.mock("@/lib/data-layer/insights.service", () => ({ fetchActiveRecurring }));

import { loadStandingOrders, loadTitheBalance } from "./assistant-extras";

function recurring(partial: Partial<RecurringTransaction> = {}): RecurringTransaction {
  return {
    id: "rec-1",
    status: "active",
    start_date: "2026-01-01",
    next_due_date: "2026-11-01",
    frequency: "monthly",
    calendar_type: "gregorian",
    anchor_month_code: null,
    day_of_month: 10,
    execution_count: 0,
    description: "שכר דירה",
    amount: 2500,
    currency: "ILS",
    type: "expense",
    ...partial,
  };
}

describe("loadTitheBalance", () => {
  beforeEach(() => {
    fetchServerTitheBalance.mockReset();
  });

  it("maps the server breakdown onto the chat balance shape", async () => {
    fetchServerTitheBalance.mockResolvedValue({
      total_balance: 340,
      maaser_balance: 280,
      chomesh_balance: 60,
    });

    await expect(loadTitheBalance("user-1")).resolves.toEqual({
      total: 340,
      maaser: 280,
      chomesh: 60,
    });
    expect(fetchServerTitheBalance).toHaveBeenCalledWith("user-1");
  });

  it("passes a null user id through for desktop callers", async () => {
    fetchServerTitheBalance.mockResolvedValue({
      total_balance: 0,
      maaser_balance: 0,
      chomesh_balance: 0,
    });

    await expect(loadTitheBalance(null)).resolves.toEqual({
      total: 0,
      maaser: 0,
      chomesh: 0,
    });
    expect(fetchServerTitheBalance).toHaveBeenCalledWith(null);
  });

  it("returns null when the balance cannot be read", async () => {
    fetchServerTitheBalance.mockResolvedValue(null);
    await expect(loadTitheBalance("user-1")).resolves.toBeNull();
  });
});

describe("loadStandingOrders", () => {
  beforeEach(() => {
    fetchActiveRecurring.mockReset();
  });

  it("maps active recurring rows onto the standing-order chat card shape", async () => {
    fetchActiveRecurring.mockResolvedValue([
      recurring(),
      recurring({
        id: "rec-2",
        description: undefined,
        recipient: "כולל",
        day_of_month: undefined,
        amount: 100,
        type: "donation",
        frequency: "weekly",
        currency: "USD",
      }),
    ]);

    await expect(loadStandingOrders()).resolves.toEqual([
      {
        id: "rec-1",
        amount: 2500,
        currency: "ILS",
        type: "expense",
        frequency: "monthly",
        description: "שכר דירה",
        dayOfMonth: 10,
      },
      {
        id: "rec-2",
        amount: 100,
        currency: "USD",
        type: "donation",
        frequency: "weekly",
        description: "כולל",
        dayOfMonth: null,
      },
    ]);
  });

  it("uses an empty description when both description and recipient are missing", async () => {
    fetchActiveRecurring.mockResolvedValue([
      recurring({ description: undefined, recipient: undefined }),
    ]);

    await expect(loadStandingOrders()).resolves.toEqual([
      expect.objectContaining({ id: "rec-1", description: "", dayOfMonth: 10 }),
    ]);
  });

  it("returns an empty list when there are no active standing orders", async () => {
    fetchActiveRecurring.mockResolvedValue([]);
    await expect(loadStandingOrders()).resolves.toEqual([]);
  });

  it("prefers description over recipient when both are set", async () => {
    fetchActiveRecurring.mockResolvedValue([
      recurring({ description: "ארנונה", recipient: "עירייה" }),
    ]);

    const rows = await loadStandingOrders();
    expect(rows[0]?.description).toBe("ארנונה");
  });
});
