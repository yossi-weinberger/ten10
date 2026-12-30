/**
 * @vitest-environment jsdom
 */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Menu } from "lucide-react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Sidebar } from "./Sidebar";
import {
  focusMobileNavSheetOnOpen,
  mobileNavSheetCloseFocusClassName,
} from "./mobileNavSheetFocus";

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

function MobileNavSheet() {
  return (
    <TooltipProvider>
      <Sheet>
        <SheetTrigger asChild>
          <Button aria-label="menu.open">
            <Menu className="h-6 w-6" />
          </Button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className={mobileNavSheetCloseFocusClassName}
          onOpenAutoFocus={focusMobileNavSheetOnOpen}
        >
          <SheetHeader>
            <SheetTitle className="sr-only">sheet.title</SheetTitle>
            <SheetDescription className="sr-only">sheet.description</SheetDescription>
          </SheetHeader>
          <Sidebar expanded inSheet />
        </SheetContent>
      </Sheet>
    </TooltipProvider>
  );
}

describe("mobile nav sheet initial focus", () => {
  it("focuses the close button instead of Contact us", async () => {
    const user = userEvent.setup();
    render(<MobileNavSheet />);

    await user.click(screen.getByRole("button", { name: "menu.open" }));

    const closeButton = await screen.findByRole("button", { name: "actions.close" });
    await waitFor(() => {
      expect(closeButton).toHaveFocus();
    });
    expect(screen.getByRole("button", { name: "menu.contact" })).not.toHaveFocus();
    expect(closeButton.parentElement).toHaveClass(
      "[&>button:focus:not(:focus-visible)]:ring-0",
    );
  });

  it("returns focus to the menu button after Escape", async () => {
    const user = userEvent.setup();
    render(<MobileNavSheet />);

    const menuButton = screen.getByRole("button", { name: "menu.open" });
    await user.click(menuButton);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "actions.close" })).toHaveFocus();
    });

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(menuButton).toHaveFocus();
    });
  });
});
