// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FormProvider, useForm } from "react-hook-form";
import type { TransactionFormValues } from "@/lib/schemas";
import { TransactionCheckboxes } from "@/components/forms/transaction-form-parts/TransactionCheckboxes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PlatformProvider } from "@/contexts/PlatformContext";
import { OpeningBalanceModal } from "@/components/settings/OpeningBalanceModal";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    ready: true,
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

/** Mobile drawer; `touch` makes the flag "?" a touch device (tap opens the tooltip). */
function stubMatchMedia(touch: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches:
        query.includes("max-width: 767px") ||
        (touch && (query.includes("pointer: coarse") || query.includes("hover: none"))),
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

const settle = (ms = 700) => new Promise((resolve) => setTimeout(resolve, ms));

const openDialogs = () =>
  screen
    .queryAllByRole("dialog", { hidden: true })
    .filter((d) => d.getAttribute("data-state") !== "closed");

function FlagsHarness() {
  const form = useForm<TransactionFormValues>({
    defaultValues: {
      type: "expense",
      isRecognized: false,
      is_chomesh: false,
    } as Partial<TransactionFormValues> as TransactionFormValues,
  });
  return (
    <PlatformProvider>
      <TooltipProvider>
        <FormProvider {...form}>
          <TransactionCheckboxes form={form} selectedType="expense" />
        </FormProvider>
      </TooltipProvider>
    </PlatformProvider>
  );
}

const QUESTION_MARK = "transactionForm.recognizedExpense.tooltip";

async function closeHelp(user: ReturnType<typeof userEvent.setup>) {
  // Escape can first dismiss a tooltip that is still open; press until the help is gone.
  for (let i = 0; i < 3 && openDialogs().length > 0; i++) {
    await user.keyboard("{Escape}");
    await settle();
  }
  expect(openDialogs()).toHaveLength(0);
}

describe("help opened from the flag tooltip's full explanation button (mobile)", () => {
  it("returns focus to the flag '?' button after the tooltip button unmounts", async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<FlagsHarness />);
    const questionMark = await screen.findByRole("button", { name: QUESTION_MARK });

    // Touch tap on "?" opens the tooltip; it does not open the guide.
    fireEvent.pointerDown(questionMark, { pointerType: "touch" });
    fireEvent.click(questionMark);
    const fullExplanation = await screen.findByRole("button", {
      name: /help\.fullExplanation/,
    });

    fireEvent.pointerDown(fullExplanation, { pointerType: "touch" });
    fullExplanation.focus();
    fireEvent.click(fullExplanation);
    await waitFor(() =>
      expect(document.querySelector("[data-guide-section]")).not.toBeNull(),
    );
    await settle();

    await closeHelp(user);
    expect(fullExplanation.isConnected).toBe(false);
    expect(document.activeElement).toBe(questionMark);
  });

  it("returns focus to the flag '?' when the tap closed the tooltip before the click", async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<FlagsHarness />);
    const questionMark = await screen.findByRole("button", { name: QUESTION_MARK });

    fireEvent.pointerDown(questionMark, { pointerType: "touch" });
    fireEvent.click(questionMark);
    const fullExplanation = await screen.findByRole("button", {
      name: /help\.fullExplanation/,
    });

    // Real browsers: the tap moves focus into the tooltip button, which blurs the "?"
    // trigger and closes the tooltip, so its aria-describedby is gone before the click.
    // jsdom does not blur on this tap, so drop the link the way the browser does.
    fireEvent.pointerDown(fullExplanation, { pointerType: "touch" });
    fullExplanation.focus();
    questionMark.removeAttribute("aria-describedby");
    fireEvent.click(fullExplanation);
    await waitFor(() =>
      expect(document.querySelector("[data-guide-section]")).not.toBeNull(),
    );
    await settle();

    await closeHelp(user);
    expect(fullExplanation.isConnected).toBe(false);
    expect(document.activeElement).toBe(questionMark);
  });
});

describe("help opened by a click that does not focus the button (mobile)", () => {
  it("returns focus to the flag '?' button", async () => {
    stubMatchMedia(false);
    render(<FlagsHarness />);
    const questionMark = await screen.findByRole("button", { name: QUESTION_MARK });
    const user = userEvent.setup();

    // Safari-style mouse click: pointerdown + click, focus stays on <body>.
    fireEvent.pointerDown(questionMark, { pointerType: "mouse" });
    fireEvent.click(questionMark);
    await waitFor(() =>
      expect(document.querySelector("[data-guide-section]")).not.toBeNull(),
    );
    await settle();

    await closeHelp(user);
    expect(document.activeElement).toBe(questionMark);
  });

  it("returns focus to the OpeningBalanceModal help button", async () => {
    stubMatchMedia(false);
    render(
      <PlatformProvider>
        <OpeningBalanceModal isOpen onClose={() => {}} />
      </PlatformProvider>,
    );
    const trigger = await screen.findByRole("button", {
      name: /help\.labels\.openingBalance/,
    });
    const user = userEvent.setup();

    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.pointerDown(trigger, { pointerType: "mouse" });
    fireEvent.click(trigger);
    await waitFor(() => expect(openDialogs().length).toBeGreaterThan(1));
    await settle();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(openDialogs()).toHaveLength(1));
    await settle();
    expect(document.activeElement).toBe(trigger);
  });
});
