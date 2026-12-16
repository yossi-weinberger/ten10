// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

function stubMatchMedia(desktop: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: desktop ? !query.includes("max-width: 767px") : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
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

const openDialogs = () =>
  screen
    .queryAllByRole("dialog", { hidden: true })
    .filter((d) => d.getAttribute("data-state") !== "closed");

const helpDialog = () =>
  openDialogs().find((d) => d.textContent?.includes("articles.getting-started.title"));

const settle = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));

for (const desktop of [true, false]) {
  describe(`nested help sheet focus in OpeningBalanceModal (${desktop ? "desktop sheet" : "mobile drawer"})`, () => {
    async function openModalAndHelp(user: ReturnType<typeof userEvent.setup>) {
      stubMatchMedia(desktop);
      render(
        <PlatformProvider>
          <OpeningBalanceModal isOpen onClose={() => {}} />
        </PlatformProvider>
      );
      const trigger = await screen.findByRole("button", {
        name: /help\.labels\.openingBalance/,
      });
      trigger.focus();
      await user.keyboard("{Enter}");
      await waitFor(() => expect(helpDialog()).toBeDefined());
      await settle();
      return trigger;
    }

    it("moves focus into the help sheet on open, and Tab stays inside it", async () => {
      const user = userEvent.setup();
      await openModalAndHelp(user);
      const sheet = helpDialog()!;
      expect(document.activeElement !== null && sheet.contains(document.activeElement)).toBe(true);

      for (let i = 0; i < 12; i++) {
        await user.tab();
        expect(document.activeElement !== null && sheet.contains(document.activeElement), `Tab #${i + 1}`).toBe(true);
      }
    });

    it("returns focus to the help trigger after closing with an overlay click", async () => {
      const user = userEvent.setup();
      const trigger = await openModalAndHelp(user);
      const sheet = helpDialog()!;
      const overlay = [...document.querySelectorAll<HTMLElement>("div.fixed.inset-0")].find(
        (el) => el.getAttribute("data-state") === "open" && !el.contains(sheet) && el !== sheet,
      );
      expect(overlay, "overlay").toBeDefined();
      await user.click(overlay!);
      await waitFor(() => expect(helpDialog()).toBeUndefined());
      await settle();
      expect(openDialogs()).toHaveLength(1);
      expect(document.activeElement).toBe(trigger);
    });

    it.each(["escape", "close button"] as const)(
      "returns focus to the help trigger after closing with %s",
      async (how) => {
        const user = userEvent.setup();
        const trigger = await openModalAndHelp(user);
        if (how === "escape") {
          await user.keyboard("{Escape}");
        } else {
          const close = helpDialog()!.querySelector<HTMLElement>("button");
          expect(close, "close button").not.toBeNull();
          await user.click(close!);
        }
        await waitFor(() => expect(helpDialog()).toBeUndefined());
        await settle();
        expect(openDialogs()).toHaveLength(1);
        expect(document.activeElement).toBe(trigger);
      }
    );
  });
}
