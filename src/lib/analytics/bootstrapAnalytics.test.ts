import { beforeEach, describe, expect, it, vi } from "vitest";

const isPostHogSupported = vi.hoisted(() => vi.fn());
const getEnvironmentType = vi.hoisted(() => vi.fn());
const initPostHog = vi.hoisted(() => vi.fn());
const capturePostHogPageview = vi.hoisted(() => vi.fn());
const captureFirstTouchUtm = vi.hoisted(() => vi.fn());
const trackAuthCallbackError = vi.hoisted(() => vi.fn());

vi.mock("@/lib/analytics/posthogClient", () => ({
  isPostHogSupported,
  getEnvironmentType,
  initPostHog,
  capturePostHogPageview,
}));
vi.mock("@/lib/analytics/firstTouchUtm", () => ({ captureFirstTouchUtm }));
vi.mock("@/lib/analytics/authErrorEvents", () => ({ trackAuthCallbackError }));

import { bootstrapAnalytics } from "./bootstrapAnalytics";

describe("bootstrapAnalytics", () => {
  beforeEach(() => {
    isPostHogSupported.mockReset();
    getEnvironmentType.mockReset();
    initPostHog.mockReset();
    capturePostHogPageview.mockReset();
    captureFirstTouchUtm.mockReset();
    trackAuthCallbackError.mockReset();
  });

  it("captures first-touch UTM, then inits, then reads the raw callback URL, then pageviews, on prod", () => {
    isPostHogSupported.mockReturnValue(true);
    getEnvironmentType.mockReturnValue("prod");
    const order: string[] = [];
    captureFirstTouchUtm.mockImplementation(() => order.push("utm"));
    initPostHog.mockImplementation(() => order.push("init"));
    trackAuthCallbackError.mockImplementation(() => {
      order.push("callback");
      return false;
    });
    capturePostHogPageview.mockImplementation(() => order.push("pageview"));

    bootstrapAnalytics();

    expect(order).toEqual(["utm", "init", "callback", "pageview"]);
    expect(captureFirstTouchUtm).toHaveBeenCalledTimes(1);
    expect(trackAuthCallbackError).toHaveBeenCalledTimes(1);
  });

  it("does not capture first-touch UTM on a preview host, but still inits", () => {
    isPostHogSupported.mockReturnValue(true);
    getEnvironmentType.mockReturnValue("preview");

    bootstrapAnalytics();

    expect(captureFirstTouchUtm).not.toHaveBeenCalled();
    expect(initPostHog).toHaveBeenCalledTimes(1);
    expect(trackAuthCallbackError).toHaveBeenCalledTimes(1);
    expect(capturePostHogPageview).toHaveBeenCalledTimes(1);
  });

  it("does nothing when PostHog is not supported", () => {
    isPostHogSupported.mockReturnValue(false);
    getEnvironmentType.mockReturnValue("prod");

    bootstrapAnalytics();

    expect(captureFirstTouchUtm).not.toHaveBeenCalled();
    expect(initPostHog).not.toHaveBeenCalled();
    expect(trackAuthCallbackError).not.toHaveBeenCalled();
    expect(capturePostHogPageview).not.toHaveBeenCalled();
  });
});
