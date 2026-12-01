// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHECK_LONG_ARM, CHECK_SHORT_ARM, outlinePath } from "@/components/brand/brandCheck.utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SUPPORT_PAYMENT_URL } from "@/lib/support-payment";
import { FormActionButtons } from "./FormActionButtons";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "rtl" },
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubDesktopPointer() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function renderWithTooltips(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

const submitButton = () =>
  document.querySelector<HTMLButtonElement>('button[type="submit"]')!;

describe("FormActionButtons", () => {
  it("shows no symbol before saving", () => {
    render(<FormActionButtons isSubmitting={false} isSuccess={false} />);
    expect(submitButton().textContent).toContain("transactionForm.actions.submit");
    expect(submitButton().querySelector("svg")).toBeNull();
  });

  it("shows the turning symbol while saving, without dimming the button", () => {
    render(<FormActionButtons isSubmitting isSuccess={false} />);
    const button = submitButton();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain("transactionForm.actions.submitting");
    expect(button.className).toContain("disabled:opacity-100");
    expect(button.querySelector("svg")).not.toBeNull();
  });

  it("says saved as soon as the save succeeds, and the symbol becomes a one-colour check", () => {
    // The form sets success while react-hook-form still reports submitting.
    render(<FormActionButtons isSubmitting isSuccess />);
    const button = submitButton();
    expect(button.textContent).toContain("transactionForm.messages.success");
    // jsdom has no Element.animate, so the check is drawn at once, as with reduced motion.
    const [ringPath, ...slicePaths] = Array.from(button.querySelectorAll("path"));
    expect(ringPath.getAttribute("d")).toBe(outlinePath(CHECK_LONG_ARM));
    // One colour: the gold slice is hidden and its text-coloured copy is the short arm.
    const gold = slicePaths.find((p) => p.classList.contains("fill-accent"));
    const shortArm = slicePaths.find((p) => p.classList.contains("fill-current"));
    expect(gold?.getAttribute("opacity")).toBe("0");
    expect(shortArm?.getAttribute("opacity")).toBe("1");
    expect(shortArm?.getAttribute("d")).toBe(outlinePath(CHECK_SHORT_ARM));
  });

  it("says saving and saved, not adding and added, when editing", () => {
    const { rerender } = render(<FormActionButtons isSubmitting isSuccess={false} isEditMode />);
    expect(submitButton().textContent).toContain("transactionForm.actions.saving");
    rerender(<FormActionButtons isSubmitting={false} isSuccess isEditMode />);
    expect(submitButton().textContent).toContain("transactionForm.messages.updateSuccess");
  });

  it("puts the support link, Cancel and Save in one row for donations, Save at the end like main", () => {
    stubDesktopPointer();
    const onCancel = vi.fn();
    renderWithTooltips(
      <FormActionButtons isSubmitting={false} isSuccess={false} selectedType="donation" isEditMode onCancel={onCancel} />,
    );
    const row = screen.getByTestId("donation-action-row");
    const link = screen.getByRole("link", { name: /transactionForm.actions.donateToInstitute/ });
    const cancel = screen.getByRole("button", { name: "transactionForm.actions.cancel" });
    // Same order as other types: Cancel then Save, kept together after the support link.
    expect(row.firstElementChild).toBe(link);
    expect(Array.from(row.lastElementChild!.children)).toEqual([cancel, submitButton()]);
    expect(row.className).toContain("items-stretch");
    expect(row.className).toContain("justify-end");
    // Save keeps its natural size so it stays where it is for other types; the link fills the rest.
    expect(submitButton().className).not.toContain("grow");
    expect(link.className).toContain("grow");
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("keeps the support link's target unchanged", () => {
    stubDesktopPointer();
    renderWithTooltips(<FormActionButtons isSubmitting={false} isSuccess={false} selectedType="donation" />);
    const link = screen.getByRole("link", { name: /transactionForm.actions.donateToInstitute/ });
    expect(link).toHaveAttribute("href", SUPPORT_PAYMENT_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it.each(["income", "expense", "non_tithe_donation", ""] as const)(
    "shows no support link and keeps the plain layout for %s",
    (selectedType) => {
      renderWithTooltips(<FormActionButtons isSubmitting={false} isSuccess={false} selectedType={selectedType} />);
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.queryByTestId("donation-action-row")).toBeNull();
      expect(submitButton().className).not.toContain("h-auto");
    },
  );
});
