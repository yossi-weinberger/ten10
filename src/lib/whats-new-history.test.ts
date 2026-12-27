import { describe, expect, it } from "vitest";
import {
  CURRENT_WHATS_NEW_VERSION,
  whatsNewHistory,
  type WhatsNewHistoryRelease,
} from "./whats-new-history";

/** Lexicographic semver-ish compare for dotted numeric versions (e.g. 0.8.0 > 0.7.5). */
function compareVersionStrings(a: string, b: string): number {
  const left = a.split(".").map((part) => Number(part));
  const right = b.split(".").map((part) => Number(part));
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index] ?? 0;
    const r = right[index] ?? 0;
    if (l !== r) return l - r;
  }
  return 0;
}

function findReleaseByVersion(
  version: string,
): WhatsNewHistoryRelease | undefined {
  return whatsNewHistory.find((release) => release.version === version);
}

describe("CURRENT_WHATS_NEW_VERSION", () => {
  it("matches the newest history entry", () => {
    expect(whatsNewHistory.length).toBeGreaterThan(0);
    expect(CURRENT_WHATS_NEW_VERSION).toBe(whatsNewHistory[0].version);
  });

  it("uses a dotted numeric version string", () => {
    expect(CURRENT_WHATS_NEW_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("whatsNewHistory ordering", () => {
  it("lists releases newest-first by version", () => {
    for (let index = 0; index < whatsNewHistory.length - 1; index += 1) {
      const newer = whatsNewHistory[index].version;
      const older = whatsNewHistory[index + 1].version;
      expect(
        compareVersionStrings(newer, older),
        `${newer} should be newer than ${older}`,
      ).toBeGreaterThan(0);
    }
  });

  it("lists releases newest-first by ISO date", () => {
    for (let index = 0; index < whatsNewHistory.length - 1; index += 1) {
      const newerDate = whatsNewHistory[index].date;
      const olderDate = whatsNewHistory[index + 1].date;
      expect(
        newerDate >= olderDate,
        `${newerDate} should be on/after ${olderDate}`,
      ).toBe(true);
    }
  });

  it("keeps versions unique", () => {
    const versions = whatsNewHistory.map((release) => release.version);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("keeps translation keys unique", () => {
    const keys = whatsNewHistory.map((release) => release.translationKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("whatsNewHistory version lookup", () => {
  it("finds the current release by version", () => {
    const current = findReleaseByVersion(CURRENT_WHATS_NEW_VERSION);
    expect(current).toBeDefined();
    expect(current?.version).toBe(CURRENT_WHATS_NEW_VERSION);
    expect(current?.itemKeys.length).toBeGreaterThan(0);
  });

  it("finds a mid-history release by exact version", () => {
    const mid = findReleaseByVersion("0.5.0");
    expect(mid).toEqual({
      version: "0.5.0",
      date: "2026-01-22",
      translationKey: "v050",
      itemKeys: ["currencyConversion", "defaultCurrency", "localizedFormatting"],
    });
  });

  it("finds the oldest release by version", () => {
    const oldest = whatsNewHistory[whatsNewHistory.length - 1];
    expect(findReleaseByVersion(oldest.version)).toBe(oldest);
    expect(oldest.version).toBe("0.2.5");
  });

  it("returns undefined for unknown or empty versions", () => {
    expect(findReleaseByVersion("9.9.9")).toBeUndefined();
    expect(findReleaseByVersion("")).toBeUndefined();
    expect(findReleaseByVersion("0.8")).toBeUndefined();
    expect(findReleaseByVersion("v0.8.0")).toBeUndefined();
  });
});

describe("whatsNewHistory release shape", () => {
  it("requires non-empty fields on every release", () => {
    for (const release of whatsNewHistory) {
      expect(release.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(release.translationKey).toMatch(/^v\d+$/);
      expect(release.itemKeys.length, release.version).toBeGreaterThan(0);
      for (const key of release.itemKeys) {
        expect(key, `${release.version}:${key}`).toMatch(/^[a-zA-Z][a-zA-Z0-9]*$/);
      }
    }
  });

  it("keeps itemKeys unique within each release", () => {
    for (const release of whatsNewHistory) {
      expect(
        new Set(release.itemKeys).size,
        release.version,
      ).toBe(release.itemKeys.length);
    }
  });

  it("parses every release date as a valid UTC calendar day", () => {
    for (const release of whatsNewHistory) {
      const parsed = new Date(`${release.date}T00:00:00.000Z`);
      expect(Number.isNaN(parsed.getTime()), release.date).toBe(false);
      expect(parsed.toISOString().slice(0, 10)).toBe(release.date);
    }
  });
});

describe("whatsNewHistory edge cases", () => {
  it("does not treat a shorter prefix as equal to a full version", () => {
    expect(compareVersionStrings("0.8", "0.8.0")).toBe(0);
    expect(findReleaseByVersion("0.8")).toBeUndefined();
    expect(findReleaseByVersion("0.8.0")).toBeDefined();
  });

  it("supports string comparison used by the What's New modal gate", () => {
    // WhatsNewModal uses lexicographic `<` on dotted versions; history must stay
    // zero-padded-compatible (single-digit segments) so that gate stays correct.
    expect("0.7.5" < CURRENT_WHATS_NEW_VERSION).toBe(true);
    expect("0.8.0" < CURRENT_WHATS_NEW_VERSION).toBe(false);
    expect("0.2.5" < "0.2.9").toBe(true);
    for (const release of whatsNewHistory.slice(1)) {
      expect(release.version < CURRENT_WHATS_NEW_VERSION).toBe(true);
    }
  });

  it("exposes at least one item for the current release notes", () => {
    const current = whatsNewHistory[0];
    expect(current.itemKeys).toEqual([
      "hebrewCalendar",
      "hebrewRecurring",
      "maaserYear",
    ]);
  });
});
