// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

const { mockGetTransactionsCountStrict } = vi.hoisted(() => ({
  mockGetTransactionsCountStrict: vi.fn(async () => 25),
}));

vi.mock("@/lib/data-layer/transactions.service", () => ({
  getTransactionsCountStrict: (...args: unknown[]) =>
    mockGetTransactionsCountStrict(...args),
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
    mockGetTransactionsCountStrict.mockReset();
    mockGetTransactionsCountStrict.mockResolvedValue(25);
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

describe("HomeFeedbackCard unknown transaction count", () => {
  beforeEach(() => {
    cleanup();
    mockGetTransactionsCountStrict.mockReset();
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

  it("keeps the feedback button visible when the count is unknown", async () => {
    mockGetTransactionsCountStrict.mockRejectedValue(
      new Error("Transaction count is unknown"),
    );

    renderSidebarFeedback(true);

    expect(
      await screen.findByRole("button", { name: "menu.feedback" }),
    ).toBeInTheDocument();
  });

  it("hides the feedback button when the finite count is below the threshold", async () => {
    mockGetTransactionsCountStrict.mockResolvedValue(0);

    renderSidebarFeedback(true);

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.queryByRole("button", { name: "menu.feedback" }),
    ).not.toBeInTheDocument();
  });
});
