import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabaseClient", () => ({
  supabase: { rpc },
}));

vi.mock("@/lib/ai/flags", () => ({ aiCallsAllowed: () => true }));

import { deleteUserRule, disableUserRule, enableUserRule, listUserRules } from "./user-rules";

describe("disableUserRule", () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it("turns a rule off by name and type", async () => {
    rpc.mockResolvedValue({ data: { disabled: true }, error: null });

    await expect(disableUserRule("acme", "recognized-expense")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("disable_ai_user_rule", {
      p_name: "acme",
      p_type: "recognized-expense",
    });
  });

  it("reports a missing rule as a failure", async () => {
    rpc.mockResolvedValue({ data: { error: "NOT_FOUND" }, error: null });

    await expect(disableUserRule("acme", "exempt-income")).resolves.toBe(false);
  });
});

describe("listUserRules, enableUserRule, deleteUserRule", () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it("lists active and disabled rules with their ids and drops malformed rows", async () => {
    rpc.mockResolvedValue({
      data: [
        { id: "a", name: "acme", type: "recognized-expense", status: "active" },
        { id: "b", name: "charity", type: "non_tithe_donation", status: "disabled" },
        { id: "c", name: "draft", type: "recognized-expense", status: "draft" },
        { name: "no-id", type: "recognized-expense", status: "active" },
      ],
      error: null,
    });

    await expect(listUserRules()).resolves.toEqual([
      { id: "a", name: "acme", type: "recognized-expense", status: "active" },
      { id: "b", name: "charity", type: "non_tithe_donation", status: "disabled" },
    ]);
    expect(rpc).toHaveBeenCalledWith("list_ai_user_rules_all");
  });

  it("enables a rule by id", async () => {
    rpc.mockResolvedValue({ data: { enabled: true }, error: null });
    await expect(enableUserRule("b")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("enable_ai_user_rule", { p_rule_id: "b" });

    rpc.mockResolvedValue({ data: { error: "DUPLICATE_ACTIVE" }, error: null });
    await expect(enableUserRule("b")).resolves.toBe(false);
  });

  it("deletes a rule by id", async () => {
    rpc.mockResolvedValue({ data: { deleted: true }, error: null });
    await expect(deleteUserRule("b")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("delete_ai_user_rule", { p_rule_id: "b" });

    rpc.mockResolvedValue({ data: { error: "NOT_FOUND" }, error: null });
    await expect(deleteUserRule("b")).resolves.toBe(false);
  });
});
