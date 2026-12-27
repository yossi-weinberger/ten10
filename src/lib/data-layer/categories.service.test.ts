import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetPlatform, mockRpc, mockInvoke, mockLogger } = vi.hoisted(() => ({
  mockGetPlatform: vi.fn(),
  mockRpc: vi.fn(),
  mockInvoke: vi.fn(),
  mockLogger: {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../platformManager", () => ({
  getPlatform: () => mockGetPlatform(),
}));
vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));
vi.mock("@/lib/logger", () => ({
  logger: mockLogger,
}));

import {
  clearCategoryCache,
  clearCategoryCacheForType,
  getCategoryCacheVersion,
  getUserCategories,
} from "./categories.service";

beforeEach(() => {
  vi.clearAllMocks();
  clearCategoryCache();
  mockGetPlatform.mockReturnValue("web");
  mockRpc.mockResolvedValue({ data: [], error: null });
  mockInvoke.mockResolvedValue([]);
});

describe("getUserCategories (web)", () => {
  it("fetches via get_user_categories RPC, maps rows, and caches the result", async () => {
    mockRpc.mockResolvedValueOnce({
      data: [{ category: "Salary" }, { category: "Bonus" }],
      error: null,
    });

    await expect(getUserCategories("income")).resolves.toEqual([
      "Salary",
      "Bonus",
    ]);
    await expect(getUserCategories("income")).resolves.toEqual([
      "Salary",
      "Bonus",
    ]);

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("get_user_categories", {
      p_type: "income",
    });
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("normalizes derived types to the base type before querying and caching", async () => {
    mockRpc.mockResolvedValueOnce({
      data: [{ category: "Gift" }],
      error: null,
    });

    await expect(getUserCategories("exempt-income")).resolves.toEqual(["Gift"]);
    expect(mockRpc).toHaveBeenCalledWith("get_user_categories", {
      p_type: "income",
    });

    await expect(getUserCategories("income")).resolves.toEqual(["Gift"]);
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it("returns an empty array on RPC error, caches that empty result, and refetches after clear", async () => {
    mockRpc
      .mockResolvedValueOnce({
        data: null,
        error: { message: "rpc failed" },
      })
      .mockResolvedValueOnce({
        data: [{ category: "Fresh" }],
        error: null,
      });

    await expect(getUserCategories("expense")).resolves.toEqual([]);
    expect(mockLogger.error).toHaveBeenCalled();
    await expect(getUserCategories("expense")).resolves.toEqual([]);
    expect(mockRpc).toHaveBeenCalledTimes(1);

    clearCategoryCache();
    await expect(getUserCategories("expense")).resolves.toEqual(["Fresh"]);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it("returns an empty array when the RPC throws", async () => {
    mockRpc.mockRejectedValueOnce(new Error("network down"));

    await expect(getUserCategories("donation")).resolves.toEqual([]);
    expect(mockLogger.error).toHaveBeenCalledWith(
      "Error in fetchUserCategoriesWeb:",
      expect.any(Error),
    );
  });

  it("treats null RPC data as an empty category list", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(getUserCategories("income")).resolves.toEqual([]);
  });
});

describe("getUserCategories (desktop)", () => {
  it("invokes get_distinct_categories with the normalized base type and caches", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvoke.mockResolvedValueOnce(["Rent", "Food"]);

    await expect(getUserCategories("recognized-expense")).resolves.toEqual([
      "Rent",
      "Food",
    ]);
    expect(mockInvoke).toHaveBeenCalledWith("get_distinct_categories", {
      transactionType: "expense",
    });
    expect(mockRpc).not.toHaveBeenCalled();

    await expect(getUserCategories("expense")).resolves.toEqual([
      "Rent",
      "Food",
    ]);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it("returns an empty array when the desktop invoke fails", async () => {
    mockGetPlatform.mockReturnValue("desktop");
    mockInvoke.mockRejectedValueOnce(new Error("tauri unavailable"));

    await expect(getUserCategories("income")).resolves.toEqual([]);
    expect(mockLogger.error).toHaveBeenCalledWith(
      "Error invoking get_distinct_categories:",
      expect.any(Error),
    );
  });
});

describe("getUserCategories (loading platform)", () => {
  it("returns an empty array without calling backends", async () => {
    mockGetPlatform.mockReturnValue("loading");

    await expect(getUserCategories("income")).resolves.toEqual([]);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      "CategoriesService: Platform not yet determined",
    );
  });
});

describe("category cache helpers", () => {
  it("increments cache version when the full cache is cleared", async () => {
    mockRpc.mockResolvedValueOnce({
      data: [{ category: "A" }],
      error: null,
    });
    const versionBefore = getCategoryCacheVersion();

    await getUserCategories("income");
    clearCategoryCache();

    expect(getCategoryCacheVersion()).toBe(versionBefore + 1);

    mockRpc.mockResolvedValueOnce({
      data: [{ category: "B" }],
      error: null,
    });
    await expect(getUserCategories("income")).resolves.toEqual(["B"]);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it("clears only the requested base-type cache key after normalizing derived types", async () => {
    mockRpc
      .mockResolvedValueOnce({
        data: [{ category: "IncomeCat" }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ category: "ExpenseCat" }],
        error: null,
      });

    await getUserCategories("income");
    await getUserCategories("expense");
    expect(mockRpc).toHaveBeenCalledTimes(2);

    const versionBefore = getCategoryCacheVersion();
    clearCategoryCacheForType("exempt-income");
    expect(getCategoryCacheVersion()).toBe(versionBefore + 1);

    mockRpc.mockResolvedValueOnce({
      data: [{ category: "IncomeFresh" }],
      error: null,
    });
    await expect(getUserCategories("income")).resolves.toEqual(["IncomeFresh"]);
    await expect(getUserCategories("expense")).resolves.toEqual(["ExpenseCat"]);
    expect(mockRpc).toHaveBeenCalledTimes(3);
  });

  it("keeps web and desktop caches isolated for the same transaction type", async () => {
    mockGetPlatform.mockReturnValue("web");
    mockRpc.mockResolvedValueOnce({
      data: [{ category: "WebOnly" }],
      error: null,
    });
    await expect(getUserCategories("donation")).resolves.toEqual(["WebOnly"]);

    mockGetPlatform.mockReturnValue("desktop");
    mockInvoke.mockResolvedValueOnce(["DesktopOnly"]);
    await expect(getUserCategories("donation")).resolves.toEqual([
      "DesktopOnly",
    ]);

    mockGetPlatform.mockReturnValue("web");
    await expect(getUserCategories("donation")).resolves.toEqual(["WebOnly"]);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});
