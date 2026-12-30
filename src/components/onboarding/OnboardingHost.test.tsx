// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetTransactionsCountStrict,
  mockTrackOnboardingOffered,
  mockPlatform,
} = vi.hoisted(() => ({
  mockGetTransactionsCountStrict: vi.fn(),
  mockTrackOnboardingOffered: vi.fn(),
  mockPlatform: { current: "web" as "web" | "desktop" },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      created_at: "2026-09-01T00:00:00.000Z",
    },
  }),
}));

vi.mock("@/contexts/PlatformContext", () => ({
  usePlatform: () => ({ platform: mockPlatform.current }),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => unknown;
  }) => select({ location: { pathname: "/" } }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr" },
    ready: true,
  }),
}));

vi.mock("@/lib/data-layer/transactions.service", () => ({
  getTransactionsCountStrict: (...args: unknown[]) =>
    mockGetTransactionsCountStrict(...args),
}));

vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              terms_accepted_at: "2026-09-01T00:00:00.000Z",
              terms_version: "v1.0",
            },
            error: null,
          }),
        }),
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
  },
}));

vi.mock("@/lib/onboarding/flags", () => ({
  isNewUserOnboardingEnabled: () => true,
}));

vi.mock("@/lib/onboarding/analytics", () => ({
  trackOnboardingCompleted: vi.fn(),
  trackOnboardingOffered: (...args: unknown[]) =>
    mockTrackOnboardingOffered(...args),
  trackOnboardingRestarted: vi.fn(),
  trackOnboardingSkipped: vi.fn(),
  trackOnboardingStarted: vi.fn(),
  trackOnboardingStepCompleted: vi.fn(),
  trackOnboardingStepViewed: vi.fn(),
}));

vi.mock("@/lib/onboarding/driverHost", () => ({
  destroyOnboardingTour: vi.fn(),
  startOnboardingTour: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("./WelcomeDialog", () => ({
  WelcomeDialog: ({ open }: { open: boolean }) =>
    open ? <div>onboarding-welcome</div> : null,
}));

vi.mock("./OnboardingSuccessDialog", () => ({
  OnboardingSuccessDialog: () => null,
}));

import { useDonationStore } from "@/lib/store";
import { OnboardingHost } from "./OnboardingHost";

function renderHost() {
  return render(
    <OnboardingHost>
      <div>app-shell</div>
    </OnboardingHost>,
  );
}

beforeEach(() => {
  mockGetTransactionsCountStrict.mockReset();
  mockTrackOnboardingOffered.mockReset();
  mockPlatform.current = "web";
  useDonationStore.setState({
    _hasHydrated: true,
    settings: {
      ...useDonationStore.getState().settings,
      termsAcceptedVersion: "v1.0",
      onboarding: { version: null, status: "idle" },
    },
  });
});

afterEach(() => {
  cleanup();
});

describe("OnboardingHost transaction probe", () => {
  it("offers onboarding when the strict count succeeds with zero transactions", async () => {
    mockGetTransactionsCountStrict.mockResolvedValue(0);

    renderHost();

    expect(await screen.findByText("onboarding-welcome")).toBeInTheDocument();
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    expect(mockTrackOnboardingOffered).toHaveBeenCalledTimes(1);
  });

  it("retries once after a failed count and offers onboarding when the retry succeeds", async () => {
    mockGetTransactionsCountStrict
      .mockRejectedValueOnce(new Error("count failed"))
      .mockResolvedValueOnce(0);

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    });
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();

    expect(await screen.findByText("onboarding-welcome")).toBeInTheDocument();
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
    expect(mockTrackOnboardingOffered).toHaveBeenCalledTimes(1);
  });

  it("does not offer onboarding when the strict count fails twice", async () => {
    mockGetTransactionsCountStrict.mockRejectedValue(new Error("count failed"));

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();
    expect(mockTrackOnboardingOffered).not.toHaveBeenCalled();
  });

  it("does not offer onboarding when the user already has transactions", async () => {
    mockGetTransactionsCountStrict.mockResolvedValue(3);

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();
    expect(mockTrackOnboardingOffered).not.toHaveBeenCalled();
  });

  it("uses the same retry-and-hold behavior on desktop", async () => {
    mockPlatform.current = "desktop";
    mockGetTransactionsCountStrict.mockRejectedValue(new Error("count failed"));

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();
    expect(mockTrackOnboardingOffered).not.toHaveBeenCalled();
  });

  it("re-probes once when the browser comes back online after an unresolved failure", async () => {
    mockGetTransactionsCountStrict
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(0);

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();
    expect(mockTrackOnboardingOffered).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("online"));

    expect(await screen.findByText("onboarding-welcome")).toBeInTheDocument();
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(3);
    expect(mockTrackOnboardingOffered).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event("online"));
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(3);
  });

  it("does not offer onboarding when the online re-probe still fails", async () => {
    mockGetTransactionsCountStrict.mockRejectedValue(new Error("offline"));

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
    });

    window.dispatchEvent(new Event("online"));

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(4);
    });
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();
    expect(mockTrackOnboardingOffered).not.toHaveBeenCalled();
  });

  it("does not re-probe on online after the transaction count already resolved", async () => {
    mockGetTransactionsCountStrict.mockResolvedValue(4);

    renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    });

    window.dispatchEvent(new Event("online"));
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("onboarding-welcome")).not.toBeInTheDocument();
  });

  it("removes the online listener on unmount", async () => {
    mockGetTransactionsCountStrict.mockRejectedValue(new Error("offline"));

    const { unmount } = renderHost();

    await waitFor(() => {
      expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
    });

    unmount();
    window.dispatchEvent(new Event("online"));
    expect(mockGetTransactionsCountStrict).toHaveBeenCalledTimes(2);
  });
});
