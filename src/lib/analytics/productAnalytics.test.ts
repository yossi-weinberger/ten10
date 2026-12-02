import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import posthog from "posthog-js";
import { trackProductEvent } from "./productAnalytics";

vi.mock("posthog-js", () => ({
  default: {
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    register: vi.fn(),
  },
}));

interface MockWindow {
  location: { hostname: string; href: string };
  __TAURI_INTERNALS__?: unknown;
}

describe("trackProductEvent host guard", () => {
  let originalWindow: typeof window | undefined;

  beforeEach(() => {
    originalWindow = typeof window !== "undefined" ? window : undefined;
    vi.clearAllMocks();
    vi.stubEnv("VITE_PUBLIC_POSTHOG_PROJECT_TOKEN", "test-token");
    vi.stubEnv("VITE_POSTHOG_ALLOWED_HOSTS", "");
  });

  afterEach(() => {
    if (originalWindow) {
      globalThis.window = originalWindow;
    }
    vi.unstubAllEnvs();
  });

  function mockWindow(hostname: string) {
    const mock: MockWindow = {
      location: { hostname, href: `https://${hostname}/` },
    };
    // @ts-expect-error - mocking window for testing
    globalThis.window = mock;
  }

  it("captures on the production host", () => {
    mockWindow("ten10-app.com");
    trackProductEvent("signup_completed", { method: "google" });
    expect(posthog.capture).toHaveBeenCalledWith("signup_completed", {
      platform: "web",
      method: "google",
    });
  });

  it("captures on the www production host", () => {
    mockWindow("www.ten10-app.com");
    trackProductEvent("login_completed", { method: "email" });
    expect(posthog.capture).toHaveBeenCalledTimes(1);
  });

  it("sends nothing from a Vercel preview deployment", () => {
    mockWindow("ten10-git-fix-signup-measurement.vercel.app");
    trackProductEvent("signup_completed", { method: "google" });
    trackProductEvent("auth_error", { screen: "login" });
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("sends nothing from localhost or an unknown host", () => {
    mockWindow("localhost");
    trackProductEvent("signup_completed", { method: "google" });
    mockWindow("random.example.com");
    trackProductEvent("signup_completed", { method: "google" });
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("sends nothing in the desktop (Tauri) app", () => {
    const mock: MockWindow = {
      location: { hostname: "ten10-app.com", href: "https://ten10-app.com/" },
      __TAURI_INTERNALS__: {},
    };
    // @ts-expect-error - mocking window for testing
    globalThis.window = mock;
    trackProductEvent("signup_completed", { method: "google" });
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
