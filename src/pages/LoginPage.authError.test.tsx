// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.hoisted(() => vi.fn());
const trackProductEvent = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/contexts/PlatformContext", () => ({ usePlatform: () => ({ platform: "web" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ loading: false }) }));
vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    auth: {
      signInWithPassword,
      signInWithOAuth: vi.fn(),
      signInWithOtp: vi.fn(),
    },
  },
}));
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), promise: vi.fn(), warning: vi.fn() },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/lib/logger", () => ({
  logger: { log: () => {}, error: () => {}, warn: () => {} },
}));
vi.mock("@/components/layout/AuthLayout", () => ({
  AuthLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/icons/GoogleIcon", () => ({ GoogleIcon: () => null }));
vi.mock("@/components/brand/BrandInlineSpinner", () => ({ BrandInlineSpinner: () => null }));
vi.mock("@/lib/analytics/productAnalytics", () => ({ trackProductEvent }));

import LoginPage from "./LoginPage";

describe("LoginPage auth_error capture", () => {
  beforeEach(() => {
    trackProductEvent.mockClear();
    signInWithPassword.mockReset();
  });

  afterEach(cleanup);

  it("reports a wrong-password login as a sanitized auth_error", async () => {
    signInWithPassword.mockResolvedValue({
      error: Object.assign(new Error("Invalid login credentials"), {
        name: "AuthApiError",
        code: "invalid_credentials",
        status: 400,
      }),
    });
    const { container } = render(<LoginPage />);

    fireEvent.change(container.querySelector("#login-username") as HTMLInputElement, {
      target: { value: "someone@example.com" },
    });
    fireEvent.change(container.querySelector("#password") as HTMLInputElement, {
      target: { value: "wrong-password-123" },
    });
    fireEvent.click(screen.getByText("login.signInButton"));

    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledTimes(1));
    expect(trackProductEvent).toHaveBeenCalledWith("auth_error", {
      screen: "login",
      method: "password",
      error_code: "invalid_credentials",
      error_name: "AuthApiError",
      http_status: 400,
    });
    const payload = JSON.stringify(trackProductEvent.mock.calls);
    expect(payload).not.toContain("someone@example.com");
    expect(payload).not.toContain("wrong-password-123");
    expect(payload).not.toContain("Invalid login credentials");
  });

  it("does not report a successful login", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    const { container } = render(<LoginPage />);

    fireEvent.change(container.querySelector("#login-username") as HTMLInputElement, {
      target: { value: "someone@example.com" },
    });
    fireEvent.change(container.querySelector("#password") as HTMLInputElement, {
      target: { value: "right-password" },
    });
    fireEvent.click(screen.getByText("login.signInButton"));

    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(1));
    expect(trackProductEvent).not.toHaveBeenCalled();
  });
});
