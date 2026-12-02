import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "./routes";
import { ThemeProvider } from "./lib/theme";
import { PlatformProvider } from "./contexts/PlatformContext";
import { TWAProvider } from "./contexts/TWAContext";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";
import { AuthProvider } from "./contexts/AuthContext";
import { RefreshOnReturn } from "./components/refresh-on-return";
import posthog from "posthog-js";
import { PostHogProvider } from "posthog-js/react";
import {
  capturePostHogPageview,
  getEnvironmentType,
  initPostHog,
  isPostHogSupported,
} from "./lib/analytics/posthogClient";
import { captureFirstTouchUtm } from "./lib/analytics/firstTouchUtm";
import { trackAuthCallbackError } from "./lib/analytics/authErrorEvents";
import {
  scrubSensitiveUrl,
  stripSupportReturnFromAddressBar,
} from "./lib/analytics/urlScrubbing";
import { registerSW } from "virtual:pwa-register";
import "./index.css";
import "./lib/i18n";
import { unregisterServiceWorkersInTauri } from "./lib/utils/serviceWorkerUtils";
import { removeStaticPreloader } from "./lib/staticPreloader";

// Clean up any stale service workers in Tauri environment
unregisterServiceWorkersInTauri();

// Payment providers append payment details to the return URL (Takbull: card
// token and last four digits; SUMIT: OG-PaymentID, OG-CustomerID and similar).
// Remove them before PostHog or Vercel read `location`.
stripSupportReturnFromAddressBar();

// Register the PWA service worker with a custom error handler. Some web clients
// (observed on Chrome/Windows) reject navigator.serviceWorker.register() with a
// bare "Error: Rejected". The SW is non-load-bearing on web (no precaching;
// offline is desktop-only via SQLite), so we log and swallow the rejection instead
// of letting it surface as an uncaught exception in error tracking.
// Use console.warn (not logger.warn, which is a no-op in production) so the failure
// still leaves a lightweight breadcrumb in prod without re-throwing.
// Note: in Tauri builds the PWA plugin is disabled, so registerSW is a no-op.
registerSW({
  onRegisterError(error) {
    console.warn("[PWA] Service worker registration failed:", error);
  },
});

if (isPostHogSupported()) {
  // Read the landing URL's UTM tags and any auth-callback error before the
  // router navigates away. trackAuthCallbackError must run against the raw
  // URL, before capturePostHogPageview scrubs error/error_code/
  // error_description out of $current_url.
  if (getEnvironmentType() === "prod") captureFirstTouchUtm();
  initPostHog();
  trackAuthCallbackError();
  capturePostHogPageview();
  router.subscribe("onResolved", capturePostHogPageview);
}

const appTree = (
  <ThemeProvider defaultTheme="system" storageKey="Ten10-ui-theme">
    <PlatformProvider>
      <TWAProvider>
        <AuthProvider>
          <RefreshOnReturn />
          <RouterProvider router={router} />
          <SpeedInsights
            beforeSend={(event) => ({ ...event, url: scrubSensitiveUrl(event.url) })}
          />
          <Analytics
            beforeSend={(event) => ({ ...event, url: scrubSensitiveUrl(event.url) })}
          />
        </AuthProvider>
      </TWAProvider>
    </PlatformProvider>
  </ThemeProvider>
);

// App removes the static pre-loader when it first renders. If the first load ends on a page
// without App (e.g. the router's error page), remove it once the router has rendered.
const stopPreloaderFallback = router.subscribe("onResolved", () => {
  removeStaticPreloader();
  stopPreloaderFallback();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isPostHogSupported() ? (
      <PostHogProvider client={posthog}>{appTree}</PostHogProvider>
    ) : (
      appTree
    )}
  </StrictMode>
);
