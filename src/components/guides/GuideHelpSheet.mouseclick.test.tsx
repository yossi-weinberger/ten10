// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OpeningBalanceModal } from "@/components/settings/OpeningBalanceModal";
import { PlatformProvider } from "@/contexts/PlatformContext";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    ready: true,
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

/** Desktop sheet (min-width above 767px). */
function stubDesktop() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: !query.includes("max-width: 767px"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
  Element.prototype.setPointerCapture = vi.fn();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const settle = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));

const openDialogs = () =>
  screen
    .queryAllByRole("dialog", { hidden: true })
    .filter((d) => d.getAttribute("data-state") !== "closed");

const helpDialog = () =>
  openDialogs().find((d) => d.textContent?.includes("articles.getting-started.title"));

describe("OpeningBalanceModal help opened by a mouse click while an input keeps focus (desktop)", () => {
  it.each(["escape", "close button", "overlay click"] as const)(
    "returns focus to the help button after closing with %s",
    async (how) => {
      stubDesktop();
      const user = userEvent.setup();
      render(
        <PlatformProvider>
          <OpeningBalanceModal isOpen onClose={() => {}} />
        </PlatformProvider>,
      );
      const trigger = await screen.findByRole("button", {
        name: /help\.labels\.openingBalance/,
      });
      await settle();

      // The modal focuses its amount input; a mouse click on the help button does not
      // move focus away from it (QA repro at 1280).
      const input = document.querySelector<HTMLInputElement>('[role="dialog"] input');
      expect(input).not.toBeNull();
      input!.focus();
      expect(document.activeElement).toBe(input);

      fireEvent.pointerDown(trigger, { pointerType: "mouse", button: 0 });
      fireEvent.mouseDown(trigger, { button: 0 });
      fireEvent.pointerUp(trigger, { pointerType: "mouse", button: 0 });
      fireEvent.mouseUp(trigger, { button: 0 });
      fireEvent.click(trigger, { button: 0 });
      await waitFor(() => expect(helpDialog()).toBeDefined());
      await settle();

      const sheet = helpDialog()!;
      if (how === "escape") {
        await user.keyboard("{Escape}");
      } else if (how === "close button") {
        const close = sheet.querySelector<HTMLElement>("button");
        expect(close, "close button").not.toBeNull();
        await user.click(close!);
      } else {
        const overlay = [...document.querySelectorAll<HTMLElement>("div.fixed.inset-0")].find(
          (el) => el.getAttribute("data-state") === "open" && !el.contains(sheet) && el !== sheet,
        );
        expect(overlay, "overlay").toBeDefined();
        await user.click(overlay!);
      }
      await waitFor(() => expect(helpDialog()).toBeUndefined());
      await settle();
      expect(openDialogs()).toHaveLength(1);
      expect(document.activeElement).toBe(trigger);
    },
  );
});
