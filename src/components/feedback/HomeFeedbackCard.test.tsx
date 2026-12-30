// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HomeFeedbackCard } from "./HomeFeedbackCard";

function renderSidebarFeedback(expanded: boolean) {
  return render(
    <TooltipProvider delayDuration={0} skipDelayDuration={0}>
      <HomeFeedbackCard variant="sidebar" expanded={expanded} />
    </TooltipProvider>
  );
}

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "user-1" } }),
}));

vi.mock("@/lib/analytics/posthogClient", () => ({
  isPostHogSupported: () => true,
}));

vi.mock("@/lib/data-layer/transactions.service", () => ({
  getTransactionsCount: vi.fn(async () => 25),
}));

vi.mock("@/lib/analytics/posthogSurveys", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/analytics/posthogSurveys")
  >("@/lib/analytics/posthogSurveys");
  return {
    ...actual,
    isHomeFeedbackCompletedLocally: () => false,
    isHomeFeedbackSeenLocally: () => false,
    markHomeFeedbackSeenLocally: vi.fn(),
    captureHomeFeedbackShown: vi.fn(),
    captureHomeFeedbackDismissed: vi.fn(),
    submitHomeFeedback: vi.fn(),
  };
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      language: "en",
      dir: () => "ltr",
    },
  }),
}));

describe("HomeFeedbackCard sidebar trigger contrast", () => {
  beforeEach(() => {
    cleanup();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it("uses foreground text on the highlighted sidebar trigger (not accent-foreground)", async () => {
    renderSidebarFeedback(true);

    const trigger = await waitFor(() =>
      screen.getByRole("button", { name: "menu.feedback" })
    );

    expect(trigger.className).toContain("text-foreground");
    expect(trigger.className).toContain("hover:text-foreground");
    expect(trigger.className).toContain("bg-accent/15");
    // accent-foreground is near-black in dark mode and fails on the translucent tint.
    expect(trigger.className).not.toMatch(/(?:^|\s)text-accent-foreground(?:\s|$)/);
    expect(trigger.className).not.toMatch(
      /(?:^|\s)hover:text-accent-foreground(?:\s|$)/
    );
  });

  it("keeps foreground contrast classes when the sidebar is collapsed", async () => {
    renderSidebarFeedback(false);

    const trigger = await waitFor(() =>
      screen.getByRole("button", { name: "menu.feedback" })
    );

    expect(trigger.className).toContain("text-foreground");
    expect(trigger.className).toContain("hover:text-foreground");
    expect(trigger.className).not.toMatch(/(?:^|\s)text-accent-foreground(?:\s|$)/);
  });
});

describe("HomeFeedbackCard success check contrast", () => {
  beforeEach(() => {
    cleanup();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it("uses foreground text on the success check icon (not accent-foreground)", async () => {
    const user = userEvent.setup();
    renderSidebarFeedback(true);

    const trigger = await waitFor(() =>
      screen.getByRole("button", { name: "menu.feedback" })
    );
    await user.click(trigger);

    await user.click(
      await screen.findByRole("button", {
        name: "feedback.sources.friend_family",
      })
    );

    // Satisfaction and recommend both render 1–5; pick the first of each pair.
    const fives = await screen.findAllByRole("button", { name: "5" });
    await user.click(fives[0]);
    await user.click(fives[1]);

    await user.click(screen.getByRole("button", { name: "feedback.submit" }));

    const thanks = await screen.findByText("feedback.thanks");
    const status = thanks.closest("[role='status']");
    expect(status).not.toBeNull();

    const checkIcon = status?.querySelector("svg");
    expect(checkIcon).not.toBeNull();
    expect(checkIcon?.getAttribute("class")).toContain("text-foreground");
    // accent-foreground is near-black in dark mode and fails on the translucent tint.
    expect(checkIcon?.getAttribute("class")).not.toMatch(
      /(?:^|\s)text-accent-foreground(?:\s|$)/
    );

    const tintCircle = checkIcon?.parentElement;
    expect(tintCircle?.className).toContain("bg-accent/15");
  });
});
