import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withTimeout } from "./with-timeout";

describe("withTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves with the promise value when it settles before the timeout", async () => {
    const pending = withTimeout(
      Promise.resolve("ok"),
      1_000,
      "timed out"
    );

    await expect(pending).resolves.toBe("ok");
  });

  it("rejects with the original error when the promise rejects before the timeout", async () => {
    const pending = withTimeout(
      Promise.reject(new Error("upstream failed")),
      1_000,
      "timed out"
    );

    await expect(pending).rejects.toThrow("upstream failed");
  });

  it("rejects with the timeout message when the promise never settles", async () => {
    const pending = withTimeout(
      new Promise<string>(() => {
        /* intentionally never settles */
      }),
      50,
      "operation timed out"
    );

    const expectation = expect(pending).rejects.toThrow("operation timed out");
    await vi.advanceTimersByTimeAsync(50);
    await expectation;
  });

  it("does not reject after a late timeout once the promise has already resolved", async () => {
    let resolveLater!: (value: string) => void;
    const slow = new Promise<string>((resolve) => {
      resolveLater = resolve;
    });

    const pending = withTimeout(slow, 100, "timed out");
    resolveLater("done");
    await expect(pending).resolves.toBe("done");

    await vi.advanceTimersByTimeAsync(200);
    await expect(pending).resolves.toBe("done");
  });

  it("does not reject after a late timeout once the promise has already rejected", async () => {
    let rejectLater!: (error: Error) => void;
    const slow = new Promise<string>((_resolve, reject) => {
      rejectLater = reject;
    });

    const pending = withTimeout(slow, 100, "timed out");
    rejectLater(new Error("early failure"));
    await expect(pending).rejects.toThrow("early failure");

    await vi.advanceTimersByTimeAsync(200);
    await expect(pending).rejects.toThrow("early failure");
  });

  it("rejects with an Error instance carrying the exact timeout message", async () => {
    const pending = withTimeout(
      new Promise<never>(() => {
        /* never settles */
      }),
      10,
      "exact timeout message"
    );

    const expectation = expect(pending).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof Error && error.message === "exact timeout message"
    );
    await vi.advanceTimersByTimeAsync(10);
    await expectation;
  });

  it("uses the configured timeoutMs delay before rejecting", async () => {
    const pending = withTimeout(
      new Promise<never>(() => {
        /* never settles */
      }),
      250,
      "slow"
    );

    let settled = false;
    void pending.catch(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(249);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).rejects.toThrow("slow");
    expect(settled).toBe(true);
  });
});
