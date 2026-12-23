import { describe, expect, it } from "vitest";
import {
  FLAG_GUIDES,
  GUIDES,
  GUIDE_SLUGS,
  LISTED_GUIDES,
  getGuide,
  isGuideSlug,
  visibleSections,
  type GuideDefinition,
  type GuideSlug,
} from "./registry";
import { HALACHA_TABS } from "./search";

describe("guides registry invariants", () => {
  it("keeps GUIDE_SLUGS and GUIDES in the same order with one entry each", () => {
    expect(GUIDES.map((guide) => guide.slug)).toEqual([...GUIDE_SLUGS]);
    expect(new Set(GUIDE_SLUGS).size).toBe(GUIDE_SLUGS.length);
  });

  it("exposes a stable non-empty slug list", () => {
    expect(GUIDE_SLUGS.length).toBeGreaterThan(0);
    for (const slug of GUIDE_SLUGS) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("requires every guide to have an icon, sections, and links", () => {
    for (const guide of GUIDES) {
      expect(guide.icon, guide.slug).toBeTruthy();
      expect(guide.sections.length, guide.slug).toBeGreaterThan(0);
      expect(guide.links.length, guide.slug).toBeGreaterThan(0);
    }
  });

  it("keeps section ids unique within each guide", () => {
    for (const guide of GUIDES) {
      const ids = guide.sections.map((section) => section.id);
      expect(new Set(ids).size, guide.slug).toBe(ids.length);
    }
  });

  it("only allows known platform and tone values on sections", () => {
    for (const guide of GUIDES) {
      for (const section of guide.sections) {
        if (section.platform !== undefined) {
          expect(["web", "desktop"]).toContain(section.platform);
        }
        if (section.tone !== undefined) {
          expect(["highlight", "important"]).toContain(section.tone);
        }
      }
    }
  });

  it("marks steps guides with kind steps only", () => {
    for (const guide of GUIDES) {
      if (guide.kind !== undefined) {
        expect(guide.kind, guide.slug).toBe("steps");
      }
    }
    expect(
      GUIDES.filter((guide) => guide.kind === "steps").map((guide) => guide.slug),
    ).toEqual(["getting-started", "standing-orders", "import"]);
  });
});

describe("hidden and listed guides", () => {
  it("excludes hidden guides from LISTED_GUIDES", () => {
    expect(LISTED_GUIDES.every((guide) => !guide.hidden)).toBe(true);
    expect(LISTED_GUIDES.map((guide) => guide.slug)).not.toContain("privacy");
  });

  it("keeps the privacy guide in GUIDES and GUIDE_SLUGS while hidden", () => {
    expect(GUIDE_SLUGS).toContain("privacy");
    expect(GUIDES.map((guide) => guide.slug)).toContain("privacy");
    expect(getGuide("privacy").hidden).toBe(true);
  });

  it("hides only the privacy guide today", () => {
    expect(
      GUIDES.filter((guide) => guide.hidden).map((guide) => guide.slug),
    ).toEqual(["privacy"]);
    expect(LISTED_GUIDES).toHaveLength(GUIDES.length - 1);
    expect(LISTED_GUIDES).toEqual(GUIDES.filter((guide) => !guide.hidden));
  });

  it("still returns the hidden privacy guide via getGuide", () => {
    const privacy = getGuide("privacy");
    expect(privacy.slug).toBe("privacy");
    expect(privacy.sections.map((section) => section.id)).toEqual([
      "web-storage",
      "desktop-storage",
      "analytics",
      "app-lock",
      "your-data",
    ]);
  });
});

describe("isGuideSlug", () => {
  it("accepts every registered slug", () => {
    for (const slug of GUIDE_SLUGS) {
      expect(isGuideSlug(slug)).toBe(true);
    }
  });

  it("rejects unknown strings and non-strings", () => {
    expect(isGuideSlug("imports")).toBe(false);
    expect(isGuideSlug("privacy-policy")).toBe(false);
    expect(isGuideSlug("")).toBe(false);
    expect(isGuideSlug(null)).toBe(false);
    expect(isGuideSlug(undefined)).toBe(false);
    expect(isGuideSlug(3)).toBe(false);
    expect(isGuideSlug({})).toBe(false);
  });
});

describe("getGuide", () => {
  it("returns the matching definition for each slug", () => {
    for (const slug of GUIDE_SLUGS) {
      const guide = getGuide(slug);
      expect(guide.slug).toBe(slug);
      expect(GUIDES).toContain(guide);
    }
  });

  it("returns the same object reference on repeated lookups", () => {
    const first = getGuide("import");
    const second = getGuide("import");
    expect(first).toBe(second);
  });
});

describe("visibleSections", () => {
  const standingOrders = getGuide("standing-orders");

  it("shows shared sections on both platforms", () => {
    const webIds = visibleSections(standingOrders, "web").map(
      (section) => section.id,
    );
    const desktopIds = visibleSections(standingOrders, "desktop").map(
      (section) => section.id,
    );
    expect(webIds).toContain("create");
    expect(webIds).toContain("manage");
    expect(desktopIds).toContain("create");
    expect(desktopIds).toContain("manage");
  });

  it("filters platform-specific standing-order sections", () => {
    const webIds = visibleSections(standingOrders, "web").map(
      (section) => section.id,
    );
    const desktopIds = visibleSections(standingOrders, "desktop").map(
      (section) => section.id,
    );
    expect(webIds).toContain("when-created-web");
    expect(webIds).not.toContain("when-created-desktop");
    expect(desktopIds).toContain("when-created-desktop");
    expect(desktopIds).not.toContain("when-created-web");
  });

  it("returns every section when the guide has no platform tags", () => {
    const guide = getGuide("getting-started");
    expect(visibleSections(guide, "web")).toEqual(guide.sections);
    expect(visibleSections(guide, "desktop")).toEqual(guide.sections);
  });

  it("hides every tagged section for an unknown platform string", () => {
    const ids = visibleSections(standingOrders, "mobile").map(
      (section) => section.id,
    );
    expect(ids).toEqual(["create", "manage", "pause"]);
  });
});

describe("AI assistant gate and FLAG_GUIDES", () => {
  it("marks only ai-chat as requiring the AI assistant", () => {
    expect(
      GUIDES.filter((guide) => guide.requiresAiAssistant).map(
        (guide) => guide.slug,
      ),
    ).toEqual(["ai-chat"]);
    expect(getGuide("ai-chat").requiresAiAssistant).toBe(true);
  });

  it("points every FLAG_GUIDES entry at a real slug and section", () => {
    for (const [labelKey, { target, field }] of Object.entries(FLAG_GUIDES)) {
      expect(isGuideSlug(target.slug), labelKey).toBe(true);
      expect(field, labelKey).toMatch(/\S/);
      if (target.section) {
        const ids = getGuide(target.slug).sections.map((section) => section.id);
        expect(ids, labelKey).toContain(target.section);
      }
    }
  });

  it("keeps FLAG_GUIDES field ids unique", () => {
    const fields = Object.values(FLAG_GUIDES).map((entry) => entry.field);
    expect(new Set(fields).size).toBe(fields.length);
  });
});

describe("guide link shapes", () => {
  it("uses only known link ids and route targets", () => {
    const withTo = GUIDES.flatMap((guide) =>
      guide.links.filter(
        (link): link is Extract<GuideDefinition["links"][number], { to: string }> =>
          "to" in link,
      ),
    );
    for (const link of withTo) {
      expect(link.to.startsWith("/"), link.id).toBe(true);
    }
    expect(
      GUIDES.some((guide) =>
        guide.links.some((link) => link.id === "start_tour"),
      ),
    ).toBe(true);
  });

  it("attaches a HalachaTab only on halacha links", () => {
    for (const guide of GUIDES) {
      for (const link of guide.links) {
        if (link.id === "halacha") {
          expect(HALACHA_TABS).toContain(link.tab);
        } else {
          expect("tab" in link, `${guide.slug}:${link.id}`).toBe(false);
        }
      }
    }
  });
});

describe("GuideSlug typing helpers", () => {
  it("narrows accepted slug values through isGuideSlug", () => {
    const value: unknown = "self-employed";
    expect(isGuideSlug(value)).toBe(true);
    if (isGuideSlug(value)) {
      const slug: GuideSlug = value;
      expect(getGuide(slug).slug).toBe("self-employed");
    }
  });
});
