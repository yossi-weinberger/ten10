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
const STORAGE_KEY = "ten10_signup_tracked";
/** Leftover per-user keys from the first revision of this tracker. */
const LEGACY_KEY_PREFIX = "ten10_signup_tracked:";

const trackedInMemory = new Set<string>();

type StoredTracking = { id: string; captured_at: number };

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

function removeLegacyKeys(): void {
  const toRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(LEGACY_KEY_PREFIX)) toRemove.push(key);
  }
  for (const key of toRemove) window.localStorage.removeItem(key);
}

function readStored(now: number): StoredTracking | null {
  try {
    removeLegacyKeys();
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.id !== "string" || typeof record.captured_at !== "number") {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (now - record.captured_at > RECENT_ACCOUNT_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { id: record.id, captured_at: record.captured_at };
  } catch {
    return null;
  }
}

function wasAlreadyTracked(userId: string, now: number): boolean {
  if (trackedInMemory.has(userId)) return true;
  const stored = readStored(now);
  return stored?.id === userId;
}

function markTracked(userId: string, now: number): void {
  trackedInMemory.add(userId);
  try {
    const record: StoredTracking = { id: userId, captured_at: now };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    removeLegacyKeys();
  } catch {
    // The in-memory set still prevents duplicates for this page load.
  }
}

/** Drops the in-memory and localStorage de-dupe record (call on sign-out). */
export function clearSignupTracking(): void {
  trackedInMemory.clear();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    removeLegacyKeys();
  } catch {
    // Storage can be unavailable; the in-memory set is already empty.
  }
}

/**
 * Fires `signup_completed` once for a brand-new OAuth user. Safe to call on
 * every auth event: repeated calls, reloads, returning users, and analytics
 * failures are no-ops and never throw. Returns true only when the event was sent.
 */
export function trackOAuthSignupIfNew(
  user: User | null | undefined,
  now: number = Date.now()
): boolean {
  try {
    if (!user?.id || !isFreshOAuthUser(user, now)) return false;
    if (wasAlreadyTracked(user.id, now)) return false;

    markTracked(user.id, now);
    trackProductEvent("signup_completed", {
      method: String(user.app_metadata.provider),
      requires_email_confirm: false,
      ...getFirstTouchUtmProperties(now),
    });
    return true;
  } catch {
    // Analytics must never break the auth flow.
    return false;
  }
}

/** Test helper: forget which users were already reported in this page load. */
export function resetSignupTrackingForTests(): void {
  trackedInMemory.clear();
}
