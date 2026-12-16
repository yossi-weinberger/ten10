// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PromoVideoButton } from "./PromoVideoButton";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  );
  // jsdom does not implement media playback.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("promo video dialog focus", () => {
  it("returns focus to the promo button after Esc closes the video", async () => {
    const user = userEvent.setup();
    render(<PromoVideoButton label="promo" />);
    const trigger = screen.getByRole("button", { name: "promo" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector("video")).not.toBeNull();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.activeElement).toBe(trigger);
  });

  it("returns focus to the promo button after closing with the close button", async () => {
    const user = userEvent.setup();
    render(<PromoVideoButton label="promo" />);
    const trigger = screen.getByRole("button", { name: "promo" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog");
    await user.click(dialog.querySelector<HTMLElement>("button")!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.activeElement).toBe(trigger);
  });
});
