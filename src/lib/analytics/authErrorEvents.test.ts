// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const trackProductEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics/productAnalytics", () => ({ trackProductEvent }));

import {
  sanitizeAuthError,
  trackAuthCallbackError,
  trackAuthError,
} from "./authErrorEvents";
import { scrubSensitiveUrl } from "./urlScrubbing";

const EMAIL = "someone@example.com";

function capturedPayload(): Record<string, unknown> {
  const call = trackProductEvent.mock.calls[0];
  return call[1] as Record<string, unknown>;
}

describe("auth_error capture", () => {
  beforeEach(() => {
    trackProductEvent.mockClear();
  });

  it("reports a wrong-password login with code, class name and status only", () => {
    const error = Object.assign(
      new Error(`Invalid login credentials for ${EMAIL}`),
      { name: "AuthApiError", code: "invalid_credentials", status: 400 }
    );

    trackAuthError("login", "password", error);

    expect(trackProductEvent).toHaveBeenCalledTimes(1);
    expect(trackProductEvent).toHaveBeenCalledWith("auth_error", {
      screen: "login",
      method: "password",
      error_code: "invalid_credentials",
      error_name: "AuthApiError",
      http_status: 400,
    });
    expect(JSON.stringify(capturedPayload())).not.toContain(EMAIL);
    expect(JSON.stringify(capturedPayload())).not.toContain("Invalid login");
  });

  it("never forwards messages, emails or tokens, even when placed in code or name", () => {
    const hostile = {
      message: `User ${EMAIL} secret-token-123`,
      error_description: `bad password hunter2 for ${EMAIL}`,
      code: EMAIL,
      name: `Error for ${EMAIL}`,
      status: "400",
    };

    expect(sanitizeAuthError(hostile)).toEqual({
      error_code: "unknown",
      error_name: "unknown",
      http_status: undefined,
    });

    trackAuthError("signup", "email", hostile);
    const payload = JSON.stringify(capturedPayload());
    expect(payload).not.toContain(EMAIL);
    expect(payload).not.toContain("secret-token");
    expect(payload).not.toContain("hunter2");
  });

  it("handles non-object errors and network failures", () => {
    expect(sanitizeAuthError(null)).toEqual({
      error_code: "unknown",
      error_name: "unknown",
      http_status: undefined,
    });
    expect(sanitizeAuthError("boom")).toEqual({
      error_code: "unknown",
      error_name: "unknown",
      http_status: undefined,
    });
    expect(
      sanitizeAuthError({ name: "AuthRetryableFetchError", status: 0 })
    ).toEqual({
      error_code: "unknown",
      error_name: "AuthRetryableFetchError",
      http_status: undefined,
    });
  });

  it("does not throw when analytics itself fails", () => {
    trackProductEvent.mockImplementationOnce(() => {
      throw new Error("posthog down");
    });

    expect(() => trackAuthError("login", "google", new Error("x"))).not.toThrow();
  });
});

describe("auth callback errors", () => {
  beforeEach(() => {
    trackProductEvent.mockClear();
  });

  it("reports only the error code from a query-string callback", () => {
    const reported = trackAuthCallbackError({
      search: `?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+for+${EMAIL}`,
      hash: "",
    });

    expect(reported).toBe(true);
    expect(trackProductEvent).toHaveBeenCalledWith("auth_error", {
      screen: "callback",
      method: "oauth",
      error_code: "otp_expired",
      error_name: "AuthCallbackError",
    });
    expect(JSON.stringify(capturedPayload())).not.toContain(EMAIL);
  });

  it("reads the error from the URL fragment and falls back to the OAuth error name", () => {
    const reported = trackAuthCallbackError({
      search: "",
      hash: "#error=server_error&error_description=Unable+to+exchange+external+code",
    });

    expect(reported).toBe(true);
    expect(capturedPayload()).toMatchObject({ error_code: "server_error" });
  });

  it("does nothing for a normal URL or a session fragment", () => {
    expect(trackAuthCallbackError({ search: "?utm_source=x", hash: "" })).toBe(false);
    expect(
      trackAuthCallbackError({ search: "", hash: "#access_token=abc&refresh_token=def" })
    ).toBe(false);
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("drops an error code that is not a plain machine code", () => {
    expect(
      trackAuthCallbackError({ search: `?error_code=${encodeURIComponent(EMAIL)}`, hash: "" })
    ).toBe(false);
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("reads the error code from the raw URL; scrubbing only redacts the PostHog URL string", () => {
    const raw =
      "https://ten10-app.com/?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+for+someone@example.com";
    const parsed = new URL(raw);

    const reported = trackAuthCallbackError({ search: parsed.search, hash: parsed.hash });
    expect(reported).toBe(true);
    expect(trackProductEvent).toHaveBeenCalledWith("auth_error", {
      screen: "callback",
      method: "oauth",
      error_code: "otp_expired",
      error_name: "AuthCallbackError",
    });

    const forPostHog = scrubSensitiveUrl(raw);
    expect(forPostHog).toBe(
      "https://ten10-app.com/?error=[REDACTED]&error_code=[REDACTED]&error_description=[REDACTED]"
    );
    expect(forPostHog).not.toContain("otp_expired");
    expect(forPostHog).not.toContain("access_denied");
    expect(forPostHog).not.toContain("someone@example.com");
  });
});
