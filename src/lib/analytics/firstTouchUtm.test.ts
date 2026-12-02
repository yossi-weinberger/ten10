// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  captureFirstTouchUtm,
  getFirstTouchUtmProperties,
} from "./firstTouchUtm";

const DAY_MS = 24 * 60 * 60 * 1000;

function landOn(search: string) {
  window.history.replaceState({}, "", `/landing${search}`);
}

describe("first-touch UTM persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    landOn("");
  });

  it("stores source, medium and campaign from the landing URL", () => {
    landOn("?utm_source=whatsapp&utm_medium=status&utm_campaign=status_2026_12");
    captureFirstTouchUtm();

    expect(getFirstTouchUtmProperties()).toEqual({
      first_touch_utm_source: "whatsapp",
      first_touch_utm_medium: "status",
      first_touch_utm_campaign: "status_2026_12",
    });
  });

  it("keeps the first tagged landing and ignores later ones", () => {
    landOn("?utm_source=whatsapp&utm_medium=status&utm_campaign=first");
    captureFirstTouchUtm();
    landOn("?utm_source=institute&utm_medium=email&utm_campaign=second");
    captureFirstTouchUtm();

    expect(getFirstTouchUtmProperties()).toEqual({
      first_touch_utm_source: "whatsapp",
      first_touch_utm_medium: "status",
      first_touch_utm_campaign: "first",
    });
  });

  it("stores nothing for an untagged landing and later attaches nothing", () => {
    landOn("?ref=abc");
    captureFirstTouchUtm();

    expect(window.localStorage.length).toBe(0);
    expect(getFirstTouchUtmProperties()).toEqual({});
  });

  it("stores a partial tag set as it is", () => {
    landOn("?utm_source=google");
    captureFirstTouchUtm();

    expect(getFirstTouchUtmProperties()).toEqual({
      first_touch_utm_source: "google",
    });
  });

  it("drops values that could carry personal data or are oversized", () => {
    landOn(
      `?utm_source=${encodeURIComponent("someone@example.com")}&utm_medium=${"a".repeat(101)}&utm_campaign=ok_campaign`
    );
    captureFirstTouchUtm();

    expect(getFirstTouchUtmProperties()).toEqual({
      first_touch_utm_campaign: "ok_campaign",
    });
  });

  it("expires after 90 days so a stale first touch is not attached", () => {
    const start = Date.UTC(2026, 9, 1);
    landOn("?utm_source=whatsapp");
    captureFirstTouchUtm(start);

    expect(getFirstTouchUtmProperties(start + 89 * DAY_MS)).toEqual({
      first_touch_utm_source: "whatsapp",
    });
    expect(getFirstTouchUtmProperties(start + 91 * DAY_MS)).toEqual({});

    landOn("?utm_source=institute");
    captureFirstTouchUtm(start + 91 * DAY_MS);
    expect(getFirstTouchUtmProperties(start + 91 * DAY_MS)).toEqual({
      first_touch_utm_source: "institute",
    });
  });

  it("ignores a corrupted stored record", () => {
    window.localStorage.setItem("ten10_first_touch_utm", "{not json");
    expect(getFirstTouchUtmProperties()).toEqual({});
  });
});
