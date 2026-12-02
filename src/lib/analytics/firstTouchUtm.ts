/**
 * First-touch UTM attribution for sign-ups.
 *
 * PostHog already stores `$initial_utm_*` on the person, but only for identified
 * users, and its own `utm_*` super properties follow the *latest* tagged landing.
 * To attribute a sign-up to the channel that first brought the visitor, we keep
 * the first tagged landing's utm_source / utm_medium / utm_campaign in
 * localStorage (first-party, no cookies) and attach them to `signup_completed`.
 *
 * Only these three standard parameters are read, each value is length-limited
 * and restricted to a safe character set (so an email address or token pasted
 * into a link can never be stored), and the record expires after 90 days.
 */

const STORAGE_KEY = "ten10_first_touch_utm";
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_VALUE_LENGTH = 100;
const SAFE_VALUE = /^[A-Za-z0-9_\-.~+: ]+$/;

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
type UtmKey = (typeof UTM_KEYS)[number];

type StoredFirstTouch = Partial<Record<UtmKey, string>> & { captured_at: number };

export type FirstTouchUtmProperties = Partial<
  Record<`first_touch_${UtmKey}`, string>
>;

function sanitizeValue(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const value = raw.trim();
  if (value.length === 0 || value.length > MAX_VALUE_LENGTH) return undefined;
  return SAFE_VALUE.test(value) ? value : undefined;
}

function readStored(now: number): StoredFirstTouch | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    const capturedAt = record.captured_at;
    if (typeof capturedAt !== "number" || now - capturedAt > MAX_AGE_MS) {
      return null;
    }
    const result: StoredFirstTouch = { captured_at: capturedAt };
    for (const key of UTM_KEYS) {
      const value = record[key];
      if (typeof value === "string") result[key] = sanitizeValue(value);
    }
    return result;
  } catch {
    return null;
  }
}

/**
 * Stores the UTM parameters of the current landing URL the first time a tagged
 * URL is seen. Later tagged landings never overwrite it until it expires.
 * Call before anything rewrites the URL.
 */
export function captureFirstTouchUtm(now: number = Date.now()): void {
  if (typeof window === "undefined") return;

  try {
    const params = new URLSearchParams(window.location.search);
    const found: Partial<Record<UtmKey, string>> = {};
    for (const key of UTM_KEYS) {
      const value = sanitizeValue(params.get(key));
      if (value) found[key] = value;
    }
    if (Object.keys(found).length === 0) return;
    if (readStored(now)) return;

    const record: StoredFirstTouch = { ...found, captured_at: now };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage can be unavailable (private mode, blocked); attribution is best-effort.
  }
}

/** Event properties for the stored first touch, or `{}` when there is none. */
export function getFirstTouchUtmProperties(
  now: number = Date.now()
): FirstTouchUtmProperties {
  if (typeof window === "undefined") return {};

  const stored = readStored(now);
  if (!stored) return {};

  const properties: FirstTouchUtmProperties = {};
  for (const key of UTM_KEYS) {
    const value = stored[key];
    if (value) properties[`first_touch_${key}`] = value;
  }
  return properties;
}
