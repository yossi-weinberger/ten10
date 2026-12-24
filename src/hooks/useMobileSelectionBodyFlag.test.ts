// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useMobileSelectionBodyFlag } from "./useMobileSelectionBodyFlag";

describe("useMobileSelectionBodyFlag", () => {
  afterEach(() => {
    delete document.body.dataset.mobileSelectionActive;
  });

  it("sets and clears data-mobile-selection-active on the body", () => {
    const { rerender, unmount } = renderHook(
      ({ active }: { active: boolean }) => useMobileSelectionBodyFlag(active),
      { initialProps: { active: false } },
    );

    expect(document.body.dataset.mobileSelectionActive).toBeUndefined();

    rerender({ active: true });
    expect(document.body.dataset.mobileSelectionActive).toBe("true");

    rerender({ active: false });
    expect(document.body.dataset.mobileSelectionActive).toBeUndefined();

    rerender({ active: true });
    unmount();
    expect(document.body.dataset.mobileSelectionActive).toBeUndefined();
  });
});
