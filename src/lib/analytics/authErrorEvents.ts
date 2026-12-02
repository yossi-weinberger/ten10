import { trackProductEvent } from "@/lib/analytics/productAnalytics";

/**
 * Sanitized `auth_error` analytics for the login and sign-up screens and the
 * OAuth / email-link callback.
 *
 * Only a short machine code, the error class name and an HTTP status are sent.
 * Codes are mapped to a closed allow-list (Supabase auth codes and OAuth error
 * names); anything else well-formed becomes "other". Error *messages*, the
 * `error_description` callback parameter, emails, passwords and tokens are
 * never read into the event.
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

/**
 * Paths that can receive a Supabase / OAuth redirect (Google and magic-link
 * return to the site origin `/`; password recovery returns to `/reset-password`).
 * `/login` and `/signup` are included so a future per-page redirectTo is safe.
 */
const AUTH_CALLBACK_PATHS = new Set([
  "/",
  "/login",
  "/signup",
  "/reset-password",
]);

/** Supabase auth codes we expect on login / sign-up, plus RFC 6749 OAuth errors. */
const ALLOWED_AUTH_ERROR_CODES = new Set([
  "invalid_credentials",
  "email_not_confirmed",
  "email_exists",
  "user_already_exists",
  "weak_password",
  "signup_disabled",
  "user_banned",
  "user_not_found",
  "session_not_found",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "otp_expired",
  "otp_disabled",
  "over_request_rate_limit",
  "over_email_send_rate_limit",
  "validation_failed",
  "unexpected_failure",
  "same_password",
  "email_address_invalid",
  "email_address_not_authorized",
  "provider_email_needs_verification",
  "bad_oauth_state",
  "bad_oauth_callback",
  "oauth_provider_not_supported",
  "identity_already_exists",
  "flow_state_not_found",
  "flow_state_expired",
  "bad_code_verifier",
  "request_timeout",
  "captcha_failed",
  "conflict",
  "provider_disabled",
  "email_provider_disabled",
  "access_denied",
  "invalid_request",
  "unauthorized_client",
  "unsupported_response_type",
  "invalid_scope",
  "server_error",
  "temporarily_unavailable",
  "invalid_grant",
  "invalid_client",
  "unsupported_grant_type",
]);

function pickCode(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toLowerCase();
  return CODE_PATTERN.test(code) ? code : undefined;
}

/** Allow-listed code, `"other"` if the value is well-formed but unknown, else undefined. */
function mapAuthErrorCode(value: unknown): string | undefined {
  const code = pickCode(value);
  if (!code) return undefined;
  return ALLOWED_AUTH_ERROR_CODES.has(code) ? code : "other";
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

function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed.length > 0 ? trimmed : "/";
}

export function isAuthCallbackPath(pathname: string): boolean {
  return AUTH_CALLBACK_PATHS.has(normalizePathname(pathname));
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
    error_code: mapAuthErrorCode(source.code) ?? "unknown",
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
 * allow-listed code. Returns true when an event was sent. Only runs on the
 * auth callback paths (`/`, `/login`, `/signup`, `/reset-password`).
 */
export function trackAuthCallbackError(
  location: Pick<Location, "pathname" | "search" | "hash"> = window.location
): boolean {
  if (!isAuthCallbackPath(location.pathname ?? "")) return false;

  const search = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const read = (key: string) => search.get(key) ?? hash.get(key);

  const errorCode = mapAuthErrorCode(read("error_code"));
  const oauthError = mapAuthErrorCode(read("error"));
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
