// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { GuideArticlePage } from "./GuideArticlePage";

const route = vi.hoisted(() => ({ slug: "privacy", platform: "web" }));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  Navigate: ({ to, replace }: { to: string; replace?: boolean }) => (
    <div data-testid="navigate" data-to={to} data-replace={String(replace)} />
  ),
  useNavigate: () => vi.fn(),
  useParams: () => ({ slug: route.slug }),
  useSearch: () => ({}),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

vi.mock("@/contexts/PlatformContext", () => ({
  usePlatform: () => ({ platform: route.platform }),
}));

vi.mock("@/components/onboarding/OnboardingContext", () => ({
  useOnboardingUi: () => ({ restartTour: vi.fn() }),
}));

vi.mock("@/components/guides/GuideArticle", () => ({
  GuideArticle: ({ slug }: { slug: string }) => (
    <div data-testid="article">{slug}</div>
  ),
}));

afterEach(cleanup);

describe("GuideArticlePage hidden guide", () => {
  it.each(["web", "desktop"])(
    "redirects /about/guides/privacy to /about/guides on %s",
    (platform) => {
      route.slug = "privacy";
      route.platform = platform;
      render(<GuideArticlePage />);
      const nav = screen.getByTestId("navigate");
      expect(nav).toHaveAttribute("data-to", "/about/guides");
      expect(nav).toHaveAttribute("data-replace", "true");
      expect(screen.queryByTestId("article")).not.toBeInTheDocument();
    },
  );

  it("still shows a listed guide", () => {
    route.slug = "import";
    route.platform = "web";
    render(<GuideArticlePage />);
    expect(screen.getByTestId("article")).toHaveTextContent("import");
    expect(screen.queryByTestId("navigate")).not.toBeInTheDocument();
  });
});
