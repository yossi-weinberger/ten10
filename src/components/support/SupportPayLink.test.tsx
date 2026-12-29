// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SUPPORT_PAYMENT_URL } from "@/lib/support-payment";
import { stubMatchMedia } from "@/test/stub-match-media";
import { SupportPayLink } from "./SupportPayLink";

function renderLink() {
  return render(
    <TooltipProvider delayDuration={0} skipDelayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SupportPayLink>Pay</SupportPayLink>
        </TooltipTrigger>
        <TooltipContent>Charge note</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SupportPayLink", () => {
  it("points at the SUMIT page", () => {
    stubMatchMedia({ touch: false });
    renderLink();
    expect(screen.getByRole("link", { name: "Pay" })).toHaveAttribute("href", SUPPORT_PAYMENT_URL);
    expect(SUPPORT_PAYMENT_URL).toMatch(/^https:\/\/pay\.sumit\.co\.il\//);
  });

  it("holds the first touch tap so the tooltip can be read", async () => {
    stubMatchMedia({ touch: true });
    renderLink();
    const link = screen.getByRole("link", { name: "Pay" });

    const first = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => {
      link.dispatchEvent(first);
    });

    expect(first.defaultPrevented).toBe(true);
    expect(screen.getByText("Charge note")).toBeInTheDocument();

    const second = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => {
      link.dispatchEvent(second);
    });

    expect(second.defaultPrevented).toBe(false);
  });

  it("follows the link on the first click from a mouse", () => {
    stubMatchMedia({ touch: false });
    renderLink();
    const link = screen.getByRole("link", { name: "Pay" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(false);
  });
});
