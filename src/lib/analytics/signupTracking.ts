import type { User } from "@supabase/supabase-js";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import { getFirstTouchUtmProperties } from "@/lib/analytics/firstTouchUtm";

/**
 * Email sign-ups fire `signup_completed` from the sign-up form. An OAuth
 * sign-up never passes through that form: the browser leaves for the provider
 * and returns with a ready session, so the new user is recognised from the
 * Supabase user itself.
 *
 * A user counts as freshly created when the account was created moments ago and
 * its only sign-in so far is the one that created it (`last_sign_in_at` equals
 * `created_at` within seconds). Returning users, and email accounts, never match.
 */
const RECENT_ACCOUNT_MS = 15 * 60 * 1000;
const FIRST_SIGN_IN_TOLERANCE_MS = 30 * 1000;
const TRACKED_KEY_PREFIX = "ten10_signup_tracked:";

const trackedInMemory = new Set<string>();

function isFreshOAuthUser(user: User, now: number): boolean {
  const provider = user.app_metadata?.provider;
  if (typeof provider !== "string" || provider === "" || provider === "email") {
    return false;
  }

  const createdAt = Date.parse(user.created_at ?? "");
  const lastSignInAt = Date.parse(user.last_sign_in_at ?? "");
  if (Number.isNaN(createdAt) || Number.isNaN(lastSignInAt)) return false;

  return (
    Math.abs(now - createdAt) <= RECENT_ACCOUNT_MS &&
    Math.abs(lastSignInAt - createdAt) <= FIRST_SIGN_IN_TOLERANCE_MS
  );
}

function wasAlreadyTracked(userId: string): boolean {
  if (trackedInMemory.has(userId)) return true;
  try {
    return window.localStorage.getItem(TRACKED_KEY_PREFIX + userId) === "1";
  } catch {
    return false;
  }
}

function markTracked(userId: string): void {
  trackedInMemory.add(userId);
  try {
    window.localStorage.setItem(TRACKED_KEY_PREFIX + userId, "1");
  } catch {
    // The in-memory set still prevents duplicates for this page load.
  }
}

/**
 * Fires `signup_completed` once for a brand-new OAuth user. Safe to call on
 * every auth event: repeated calls, reloads, and returning users are no-ops.
 * Returns true only when the event was sent.
 */
export function trackOAuthSignupIfNew(
  user: User | null | undefined,
  now: number = Date.now()
): boolean {
  if (!user?.id || !isFreshOAuthUser(user, now)) return false;
  if (wasAlreadyTracked(user.id)) return false;

  markTracked(user.id);
  trackProductEvent("signup_completed", {
    method: String(user.app_metadata.provider),
    requires_email_confirm: false,
    ...getFirstTouchUtmProperties(now),
  });
  return true;
}

/** Test helper: forget which users were already reported in this page load. */
export function resetSignupTrackingForTests(): void {
  trackedInMemory.clear();
}
