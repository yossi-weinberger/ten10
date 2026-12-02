// @vitest-environment jsdom

import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const trackProductEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics/productAnalytics", () => ({ trackProductEvent }));

import { captureFirstTouchUtm } from "./firstTouchUtm";
import {
  clearSignupTracking,
  resetSignupTrackingForTests,
  trackOAuthSignupIfNew,
} from "./signupTracking";

const NOW = Date.UTC(2026, 11, 2, 9, 0, 0);

function makeUser(overrides: {
  id?: string;
  provider?: string;
  createdAt?: number;
  lastSignInAt?: number;
}): User {
  const createdAt = overrides.createdAt ?? NOW - 2_000;
  return {
    id: overrides.id ?? "user-1",
    app_metadata: { provider: overrides.provider ?? "google" },
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date(createdAt).toISOString(),
    last_sign_in_at: new Date(overrides.lastSignInAt ?? createdAt + 100).toISOString(),
  } as User;
}

describe("trackOAuthSignupIfNew", () => {
  beforeEach(() => {
    trackProductEvent.mockClear();
    resetSignupTrackingForTests();
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("fires signup_completed once with method 'google' for a new Google user", () => {
    const user = makeUser({});

    expect(trackOAuthSignupIfNew(user, NOW)).toBe(true);
    expect(trackProductEvent).toHaveBeenCalledTimes(1);
    expect(trackProductEvent).toHaveBeenCalledWith("signup_completed", {
      method: "google",
      requires_email_confirm: false,
    });
  });

  it("does not repeat for the same user across auth events and reloads", () => {
    const user = makeUser({});

    trackOAuthSignupIfNew(user, NOW);
    trackOAuthSignupIfNew(user, NOW + 500);
    resetSignupTrackingForTests(); // a reload loses memory, localStorage remains
    trackOAuthSignupIfNew(user, NOW + 60_000);

    expect(trackProductEvent).toHaveBeenCalledTimes(1);
  });

  it("does not fire for a returning user whose last sign-in is later than creation", () => {
    const user = makeUser({
      createdAt: NOW - 3 * 24 * 60 * 60 * 1000,
      lastSignInAt: NOW - 1_000,
    });

    expect(trackOAuthSignupIfNew(user, NOW)).toBe(false);
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("does not fire for an old account even if it never signed in again", () => {
    const user = makeUser({ createdAt: NOW - 60 * 60 * 1000 });

    expect(trackOAuthSignupIfNew(user, NOW)).toBe(false);
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("does not fire for an email user, whose sign-up is tracked by the form", () => {
    const user = makeUser({ provider: "email" });

    expect(trackOAuthSignupIfNew(user, NOW)).toBe(false);
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("ignores missing users and users without timestamps", () => {
    expect(trackOAuthSignupIfNew(null, NOW)).toBe(false);
    expect(trackOAuthSignupIfNew(undefined, NOW)).toBe(false);
    expect(trackOAuthSignupIfNew({ id: "x" } as User, NOW)).toBe(false);
    expect(trackProductEvent).not.toHaveBeenCalled();
  });

  it("attaches the stored first-touch UTM tags", () => {
    window.history.replaceState(
      {},
      "",
      "/landing?utm_source=whatsapp&utm_medium=status&utm_campaign=status_2026"
    );
    captureFirstTouchUtm(NOW - 60_000);
    window.history.replaceState({}, "", "/");

    trackOAuthSignupIfNew(makeUser({ id: "user-utm" }), NOW);

    expect(trackProductEvent).toHaveBeenCalledWith("signup_completed", {
      method: "google",
      requires_email_confirm: false,
      first_touch_utm_source: "whatsapp",
      first_touch_utm_medium: "status",
      first_touch_utm_campaign: "status_2026",
    });
  });

  it("expires the localStorage de-dupe record after 15 minutes", () => {
    const first = makeUser({ id: "user-expire" });
    trackOAuthSignupIfNew(first, NOW);
    expect(JSON.parse(window.localStorage.getItem("ten10_signup_tracked") ?? "{}").id).toBe(
      "user-expire"
    );

    resetSignupTrackingForTests();
    const laterNow = NOW + 16 * 60 * 1000;
    const later = makeUser({ id: "user-later", createdAt: laterNow - 1_000 });
    expect(trackOAuthSignupIfNew(later, laterNow)).toBe(true);
    expect(JSON.parse(window.localStorage.getItem("ten10_signup_tracked") ?? "{}").id).toBe(
      "user-later"
    );
  });

  it("clearSignupTracking removes the record and leftover per-user keys", () => {
    const user = makeUser({ id: "user-clear" });
    trackOAuthSignupIfNew(user, NOW);
    window.localStorage.setItem("ten10_signup_tracked:legacy-id", "1");

    clearSignupTracking();

    expect(window.localStorage.getItem("ten10_signup_tracked")).toBeNull();
    expect(window.localStorage.getItem("ten10_signup_tracked:legacy-id")).toBeNull();
    expect(trackOAuthSignupIfNew(user, NOW)).toBe(true);
  });

  it("does not throw when analytics itself fails", () => {
    trackProductEvent.mockImplementationOnce(() => {
      throw new Error("posthog down");
    });
    expect(() => trackOAuthSignupIfNew(makeUser({ id: "user-throw" }), NOW)).not.toThrow();
  });
});
