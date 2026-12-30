/**
 * @vitest-environment jsdom
 */
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Sidebar } from "./Sidebar";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    ...props
  }: {
    children: React.ReactNode;
    to?: string;
  }) => <a {...props}>{children}</a>,
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => string;
  }) => select({ location: { pathname: "/" } }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}));

vi.mock("@/contexts/PlatformContext", () => ({
  usePlatform: () => ({ platform: "web" }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    session: null,
    loading: false,
  }),
}));

vi.mock("@/lib/ai/flags", () => ({
  useAiIntakeUi: () => false,
}));

vi.mock("@/components/layout/ContactDialog", () => ({
  ContactDialog: () => null,
}));

vi.mock("@/components/feedback/HomeFeedbackCard", () => ({
  HomeFeedbackCard: () => null,
}));

vi.mock("@/components/brand/BrandSidebarLogo", () => ({
  BrandSidebarLogo: () => <span data-testid="logo" />,
}));

vi.mock("@/components/layout/PlatformIndicator", () => ({
  PlatformIndicator: () => null,
}));

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
      onchange: null,
    }),
  });
});

afterEach(cleanup);

function renderSidebar(props: { expanded?: boolean; inSheet?: boolean }) {
  return render(
    <TooltipProvider>
      <Sidebar {...props} />
    </TooltipProvider>
  );
}

function navControlFor(label: string) {
  const text = screen.getByText(label);
  // NavLink uses Button asChild, so the classes land on the anchor.
  const control = text.closest("a,button");
  expect(control).not.toBeNull();
  return control as HTMLElement;
}

describe("Sidebar nav label spacing", () => {
  it("drops the default button gap on the expanded desktop rail", () => {
    renderSidebar({ expanded: true });

    expect(navControlFor("menu.addTransaction")).toHaveClass("gap-0", "px-3");
    expect(navControlFor("menu.supportUs")).toHaveClass("gap-0", "px-3");
    expect(navControlFor("menu.contact")).toHaveClass("gap-0", "px-3");
    expect(screen.getByText("menu.addTransaction")).toHaveClass("ms-4");
  });

  it("keeps the default gap on the collapsed rail", () => {
    renderSidebar({ expanded: false });

    expect(navControlFor("menu.addTransaction")).not.toHaveClass("gap-0");
    expect(navControlFor("menu.addTransaction")).toHaveClass("px-4");
    expect(navControlFor("menu.contact")).not.toHaveClass("gap-0");
    expect(navControlFor("menu.contact")).toHaveClass("px-4");
  });

  it("gives the mobile drawer the same spare-width spacing", () => {
    renderSidebar({ expanded: true, inSheet: true });

    expect(navControlFor("menu.addTransaction")).toHaveClass("gap-0", "px-3");
    expect(navControlFor("menu.addTransaction")).not.toHaveClass("px-4");
    expect(navControlFor("menu.supportUs")).toHaveClass("gap-0", "px-3");
    expect(navControlFor("menu.contact")).toHaveClass("gap-0", "px-3");
    expect(screen.getByText("menu.addTransaction")).toHaveClass("ms-4");
    expect(screen.getByText("menu.supportUs")).toHaveClass("ms-4");
    expect(screen.getByText("menu.contact")).toHaveClass("ms-4");
  });
});
