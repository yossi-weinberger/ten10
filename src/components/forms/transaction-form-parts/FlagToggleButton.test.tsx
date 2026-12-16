// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FlagToggleButton } from "./FlagToggleButton";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => "rtl" } }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  // A mouse device: jsdom has no matchMedia, and the tooltip reads it.
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  );
});

function renderFlag(props: { onHelp?: () => void; onToggle?: () => void }) {
  return render(
    <TooltipProvider>
      <FlagToggleButton
        checked={false}
        label="הוצאה מוכרת למעשר?"
        tooltip="הסבר קצר"
        helpLabel="להסבר המלא"
        onToggle={props.onToggle ?? (() => undefined)}
        onHelp={props.onHelp}
      />
    </TooltipProvider>
  );
}

describe("FlagToggleButton help", () => {
  it("a mouse or keyboard click on '?' opens the guide and does not toggle the flag", () => {
    const onHelp = vi.fn();
    const onToggle = vi.fn();
    renderFlag({ onHelp, onToggle });
    fireEvent.click(screen.getByRole("button", { name: "הסבר קצר" }));
    expect(onHelp).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("the flag is a keyboard button: Enter and Space toggle it, keys on '?' do not", () => {
    const onToggle = vi.fn();
    renderFlag({ onToggle, onHelp: vi.fn() });
    const flag = screen.getByRole("button", { name: "הוצאה מוכרת למעשר?" });
    expect(flag).toHaveAttribute("tabindex", "0");
    expect(flag).toHaveAttribute("aria-pressed", "false");
    fireEvent.keyDown(flag, { key: "Enter" });
    fireEvent.keyDown(flag, { key: " " });
    expect(onToggle).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(screen.getByRole("button", { name: "הסבר קצר" }), { key: "Enter" });
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it("without onHelp, '?' does nothing", () => {
    const onToggle = vi.fn();
    renderFlag({ onToggle });
    fireEvent.click(screen.getByRole("button", { name: "הסבר קצר" }));
    expect(onToggle).not.toHaveBeenCalled();
  });
});

