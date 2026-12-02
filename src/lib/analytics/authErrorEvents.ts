import { trackProductEvent } from "@/lib/analytics/productAnalytics";

/**
 * Sanitized `auth_error` analytics for the login and sign-up screens and the
 * OAuth / email-link callback.
 *
 * Only a short machine code, the error class name and an HTTP status are sent.
 * Error *messages*, the `error_description` callback parameter, emails,
 * passwords and tokens are never read into the event: messages can echo user
 * input, so each value must match a strict allow-list pattern or is replaced
 * by "unknown".
 */

export type AuthErrorScreen = "login" | "signup" | "callback";
export type AuthErrorMethod =
  | "password"
  | "magic_link"
  | "google"
  | "email"
  | "oauth";

const CODE_PATTERN = /^[a-z0-9_]{1,64}$/;
const NAME_PATTERN = /^[A-Za-z]{1,64}$/;

function pickCode(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toLowerCase();
  return CODE_PATTERN.test(code) ? code : undefined;
}

function pickName(value: unknown): string | undefined {
  return typeof value === "string" && NAME_PATTERN.test(value)
    ? value
    : undefined;
}

function pickStatus(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : undefined;
}

export function sanitizeAuthError(error: unknown): {
  error_code: string;
  error_name: string;
  http_status?: number;
} {
  const source =
    typeof error === "object" && error !== null
      ? (error as Record<string, unknown>)
      : {};
  return {
    error_code: pickCode(source.code) ?? "unknown",
    error_name: pickName(source.name) ?? "unknown",
    http_status: pickStatus(source.status),
  };
}

/** Reports a failed login or sign-up attempt. Never throws. */
export function trackAuthError(
  screen: AuthErrorScreen,
  method: AuthErrorMethod,
  error: unknown
): void {
  try {
    trackProductEvent("auth_error", {
      screen,
      method,
      ...sanitizeAuthError(error),
    });
  } catch {
    // Analytics must never break the auth flow.
  }
}

/**
 * Reads an error that Supabase reported by redirecting back to the app
 * (`?error=…&error_code=…` or the same in the `#fragment`) and reports only its
 * code. Returns true when an error was reported.
 */
export function trackAuthCallbackError(
  location: Pick<Location, "search" | "hash"> = window.location
): boolean {
  const search = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const read = (key: string) => search.get(key) ?? hash.get(key);

  const errorCode = pickCode(read("error_code"));
  const oauthError = pickCode(read("error"));
  if (!errorCode && !oauthError) return false;

  try {
    trackProductEvent("auth_error", {
      screen: "callback",
      method: "oauth",
      error_code: errorCode ?? oauthError ?? "unknown",
      error_name: "AuthCallbackError",
    });
  } catch {
    // Analytics must never break the auth flow.
  }
  return true;
}
