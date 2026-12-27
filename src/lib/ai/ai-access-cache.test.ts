import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginAiAccessFetch,
  clearAiAccessCache,
  completeAiAccessFetch,
  getAiAccessCacheEntry,
  isCachedAiAccessAllowed,
  setCachedAiAccessForTests,
  subscribeAiAccessCache,
} from "./ai-access-cache";

beforeEach(() => {
  clearAiAccessCache();
});

afterEach(() => {
  clearAiAccessCache();
});

describe("ai-access-cache", () => {
  it("starts as a miss: no entry and access is hidden", () => {
    expect(getAiAccessCacheEntry()).toBeNull();
    expect(isCachedAiAccessAllowed()).toBe(false);
  });

  it("treats begin for a new user as a miss that starts a pending fetch", () => {
    expect(beginAiAccessFetch("user-1")).toBe(true);
    expect(getAiAccessCacheEntry()).toEqual({ status: "pending", userId: "user-1" });
    expect(isCachedAiAccessAllowed()).toBe(false);
  });

  it("hits when the same user is already pending or ready", () => {
    expect(beginAiAccessFetch("user-1")).toBe(true);
    expect(beginAiAccessFetch("user-1")).toBe(false);

    completeAiAccessFetch("user-1", true);
    expect(beginAiAccessFetch("user-1")).toBe(false);
    expect(isCachedAiAccessAllowed()).toBe(true);
  });

  it("does not expire a ready entry until it is cleared (no TTL)", () => {
    setCachedAiAccessForTests("user-1", true);
    expect(isCachedAiAccessAllowed()).toBe(true);
    expect(getAiAccessCacheEntry()).toEqual({ status: "ready", userId: "user-1", allowed: true });
    expect(beginAiAccessFetch("user-1")).toBe(false);
    expect(isCachedAiAccessAllowed()).toBe(true);
  });

  it("invalidates on clear so the next begin is a miss again", () => {
    setCachedAiAccessForTests("user-1", true);
    clearAiAccessCache();
    expect(getAiAccessCacheEntry()).toBeNull();
    expect(isCachedAiAccessAllowed()).toBe(false);
    expect(beginAiAccessFetch("user-1")).toBe(true);
  });

  it("keys entries by userId and ignores completion for a different user", () => {
    beginAiAccessFetch("user-1");
    completeAiAccessFetch("user-2", true);
    expect(getAiAccessCacheEntry()).toEqual({ status: "pending", userId: "user-1" });
    expect(isCachedAiAccessAllowed()).toBe(false);

    completeAiAccessFetch("user-1", false);
    expect(getAiAccessCacheEntry()).toEqual({ status: "ready", userId: "user-1", allowed: false });
    expect(isCachedAiAccessAllowed()).toBe(false);
  });

  it("replaces a ready entry when a different user begins a fetch", () => {
    setCachedAiAccessForTests("user-1", true);
    expect(beginAiAccessFetch("user-2")).toBe(true);
    expect(getAiAccessCacheEntry()).toEqual({ status: "pending", userId: "user-2" });
    expect(isCachedAiAccessAllowed()).toBe(false);
  });

  it("notifies subscribers on begin, complete, clear, and test seeding", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAiAccessCache(listener);

    beginAiAccessFetch("user-1");
    completeAiAccessFetch("user-1", true);
    setCachedAiAccessForTests("user-1", false);
    clearAiAccessCache();
    expect(listener).toHaveBeenCalledTimes(4);

    unsubscribe();
    beginAiAccessFetch("user-1");
    expect(listener).toHaveBeenCalledTimes(4);
  });
});
