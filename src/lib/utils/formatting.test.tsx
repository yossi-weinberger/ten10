// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cn, formatBoolean } from "./formatting";

vi.mock("lucide-react", () => ({
  BadgeCheck: (props: { className?: string }) => (
    <svg data-testid="badge-check" className={props.className} />
  ),
}));

afterEach(() => {
  cleanup();
});

describe("formatBoolean", () => {
  it("renders a centered BadgeCheck icon when value is true", () => {
    const { container } = render(<>{formatBoolean(true)}</>);

    const wrapper = container.firstElementChild;
    expect(wrapper).toBeTruthy();
    expect(wrapper?.className).toContain("flex");
    expect(wrapper?.className).toContain("justify-center");
    expect(wrapper?.className).toContain("items-center");

    const icon = screen.getByTestId("badge-check");
    const iconClass = icon.getAttribute("class") ?? "";
    expect(iconClass).toContain("h-5");
    expect(iconClass).toContain("w-5");
    expect(iconClass).toContain("text-green-600");
  });

  it.each([
    ["false", false],
    ["null", null],
    ["undefined", undefined],
  ] as const)("returns a dash for %s", (_label, value) => {
    expect(formatBoolean(value)).toBe("-");
  });
});

describe("cn", () => {
  it("joins truthy class names with a single space", () => {
    expect(cn("a", "b", "c")).toBe("a b c");
  });

  it("drops falsy entries (undefined, null, false, empty string)", () => {
    expect(cn("keep", undefined, null, false, "", "also")).toBe("keep also");
  });

  it("returns an empty string when every input is falsy", () => {
    expect(cn(undefined, null, false, "")).toBe("");
  });

  it("returns a single class unchanged", () => {
    expect(cn("solo")).toBe("solo");
  });

  it("handles mixed conditional class patterns", () => {
    const isActive = true;
    const isDisabled = false;
    expect(cn("base", isActive && "active", isDisabled && "disabled")).toBe(
      "base active"
    );
  });
});
