import {
  capturePostHogPageview,
  getEnvironmentType,
  initPostHog,
  isPostHogSupported,
} from "@/lib/analytics/posthogClient";
import { captureFirstTouchUtm } from "@/lib/analytics/firstTouchUtm";
import { trackAuthCallbackError } from "@/lib/analytics/authErrorEvents";

/**
 * Starts PostHog and the first-touch / callback-error captures for this page
 * load. The call order matters: `trackAuthCallbackError` reads the raw URL
 * before `capturePostHogPageview` scrubs `$current_url`. First-touch UTM is
 * captured only on the production host, and only when PostHog is supported.
 */
export function bootstrapAnalytics(): void {
  if (!isPostHogSupported()) return;

  if (getEnvironmentType() === "prod") captureFirstTouchUtm();
  initPostHog();
  trackAuthCallbackError();
  capturePostHogPageview();
}
