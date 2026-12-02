// @vitest-environment jsdom

import type { ReactNode } from "react";
import { act, render } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SessionLike = { user: User } | null;
type Listener = (event: string, session: SessionLike) => Promise<void> | void;
const auth = vi.hoisted(() => ({
  listener: null as Listener | null,
  initialSession: null as SessionLike,
}));
const trackProductEvent = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (callback: Listener) => {
        auth.listener = callback;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signOut: () => Promise.resolve({ error: null }),
    },
  },
  getCachedSession: () =>
    Promise.resolve({ data: { session: auth.initialSession } }),
  invalidateSessionCache: () => {},
}));
vi.mock("@/lib/ai/share-target", () => ({
  clearSharedIntake: () => Promise.resolve(),
}));
vi.mock("@/lib/ai/ai-access-cache", () => ({ clearAiAccessCache: () => {} }));
vi.mock("@/lib/store", () => ({ useDonationStore: () => false }));
vi.mock("@/lib/i18n", () => ({
  default: { language: "he", t: (key: string) => key },
}));
vi.mock("@/lib/logger", () => ({
  logger: { log: () => {}, error: () => {}, warn: () => {} },
}));
vi.mock("./PlatformContext", () => ({ usePlatform: () => ({ platform: "web" }) }));
vi.mock("@/lib/services/currency-sync.service", () => ({ CurrencySyncService: {} }));
vi.mock("@/lib/services/preferences-sync.service", () => ({
  PreferencesSyncService: {},
}));
vi.mock("@/lib/analytics/posthogClient", () => ({ resetPostHogUser: () => {} }));
vi.mock("@/lib/analytics/posthogIdentity.service", () => ({
  syncPostHogUserIdentity: () => Promise.resolve(),
}));
vi.mock("@/lib/analytics/productAnalytics", () => ({ trackProductEvent }));
vi.mock("@/lib/calendar/calendar-preview", () => ({
  useCalendarPreview: { getState: () => ({ clearPreview: () => {} }) },
}));

import { AuthProvider, useAuth } from "./AuthContext";
import { resetSignupTrackingForTests } from "@/lib/analytics/signupTracking";

function makeUser(id: string, provider: string, ageMs: number, signedInAgainMs = 0): User {
  const created = Date.now() - ageMs;
  return {
    id,
    app_metadata: { provider },
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date(created).toISOString(),
    last_sign_in_at: new Date(created + signedInAgainMs).toISOString(),
  } as User;
}

async function emit(event: string, user: User | null) {
  await act(async () => {
    await auth.listener?.(event, user ? { user } : null);
  });
}

async function mountWithInitialSession(user: User | null, child: ReactNode = null) {
  auth.initialSession = user ? { user } : null;
  await act(async () => {
    render(<AuthProvider>{child}</AuthProvider>);
  });
}

function signupCalls() {
  return trackProductEvent.mock.calls.filter(([name]) => name === "signup_completed");
}

describe("AuthProvider signup_completed for OAuth sign-ups", () => {
  beforeEach(() => {
    trackProductEvent.mockClear();
    resetSignupTrackingForTests();
    window.localStorage.clear();
    auth.initialSession = null;
  });

  it("fires once for a new Google user who returns from the provider already signed in", async () => {
    const user = makeUser("g-new", "google", 2_000);
    await mountWithInitialSession(user);
    await emit("SIGNED_IN", user);
    await emit("INITIAL_SESSION", user);

    expect(signupCalls()).toHaveLength(1);
    expect(signupCalls()[0][1]).toMatchObject({ method: "google" });
  });

  it("fires once when the session only arrives through SIGNED_IN", async () => {
    const user = makeUser("g-signed-in", "google", 1_500);
    await mountWithInitialSession(null);
    await emit("SIGNED_IN", user);
    await emit("SIGNED_IN", user);

    expect(signupCalls()).toHaveLength(1);
  });

  it("does not fire for a returning Google user", async () => {
    const user = makeUser("g-returning", "google", 20 * 24 * 60 * 60 * 1000, 19 * 24 * 60 * 60 * 1000);
    await mountWithInitialSession(user);
    await emit("SIGNED_IN", user);

    expect(signupCalls()).toHaveLength(0);
  });

  it("does not duplicate the form's event for an email user signing in", async () => {
    const user = makeUser("e-new", "email", 2_000);
    await mountWithInitialSession(null);
    await emit("SIGNED_IN", user);

    expect(signupCalls()).toHaveLength(0);
  });

  it("does not let a throwing analytics call break sign-in bookkeeping", async () => {
    trackProductEvent.mockImplementation(() => {
      throw new Error("posthog down");
    });
    let loading: boolean | undefined;
    function Probe() {
      loading = useAuth().loading;
      return null;
    }

    const user = makeUser("g-throw", "google", 2_000);
    await expect(mountWithInitialSession(user, <Probe />)).resolves.toBeUndefined();
    expect(loading).toBe(false);

    await expect(emit("SIGNED_IN", user)).resolves.toBeUndefined();
    expect(loading).toBe(false);
  });

  it("clears the signup de-dupe record on sign-out", async () => {
    const user = makeUser("g-signout", "google", 2_000);
    await mountWithInitialSession(user);
    expect(signupCalls()).toHaveLength(1);
    expect(window.localStorage.getItem("ten10_signup_tracked")).toBeTruthy();

    await emit("SIGNED_OUT", null);
    expect(window.localStorage.getItem("ten10_signup_tracked")).toBeNull();
  });
});
