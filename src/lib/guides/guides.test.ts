import { describe, expect, it } from "vitest";
import en from "../../../public/locales/en/guides.json";
import he from "../../../public/locales/he/guides.json";
import transactionsHe from "../../../public/locales/he/transactions.json";
import {
  FLAG_GUIDES,
  GUIDES,
  GUIDE_SLUGS,
  LISTED_GUIDES,
  getGuide,
  isGuideSlug,
  visibleSections,
} from "./registry";
import { validateGuideSearch, validateHalachaSearch } from "./search";
import vercel from "../../../vercel.json";

type Article = {
  title: string;
  summary: string;
  intro: string;
  sections: Record<string, { title: string; body: string }>;
};
const articles = he.articles as Record<string, Article>;

function get(obj: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) => (value as Record<string, unknown>)?.[key],
      obj,
    );
}

describe("guides registry ↔ guides.json (he)", () => {
  it("has one registry entry per slug", () => {
    expect(GUIDES.map((guide) => guide.slug)).toEqual([...GUIDE_SLUGS]);
  });

  it("every article has title, summary, intro and every section's title and body", () => {
    for (const guide of GUIDES) {
      const article = articles[guide.slug];
      expect(article, guide.slug).toBeDefined();
      for (const key of ["title", "summary", "intro"] as const) {
        expect(article[key], `${guide.slug}.${key}`).toMatch(/\S/);
      }
      for (const section of guide.sections) {
        const text = article.sections[section.id];
        expect(text?.title, `${guide.slug}.${section.id}.title`).toMatch(/\S/);
        expect(text?.body, `${guide.slug}.${section.id}.body`).toMatch(/\S/);
      }
    }
  });

  it("has every key the simulators and the hub read", () => {
    const tt = "articles.transaction-types";
    const mc = "articles.maaser-vs-chomesh";
    const keys = [
      ...[
        "hub.title",
        "hub.open",
        "hub.back",
        "article.back",
        "article.examples",
      ],
      ...[
        "amount",
        "chomesh",
        "chomeshTip",
        "debt",
        "credit",
        "up",
        "down",
        "same",
        "balanceLabel",
      ].map((k) => `${tt}.sim.${k}`),
      ...["income", "expense", "donation", "opening"].map(
        (k) => `${tt}.sim.tab.${k}`,
      ),
      ...["title", "effect", "none", "ofAmount"].map((k) => `${tt}.recap.${k}`),
      ...getGuide("transaction-types").sections.flatMap((s) =>
        ["short", "examples"].map((k) => `${tt}.sections.${s.id}.${k}`),
      ),
      ...[
        "amount",
        "chomesh",
        "chomeshTip",
        "maaser",
        "extra",
        "up",
        "same",
      ].map((k) => `${mc}.sim.${k}`),
    ];
    for (const key of keys) expect(get(he, key), key).toMatch(/\S/);
  });

  it("in-text links point at real routes", () => {
    const routes = [
      "/about/guides",
      "/halacha",
      "/settings",
      "/transactions-table",
    ];
    for (const [slug, article] of Object.entries(articles)) {
      for (const [id, section] of Object.entries(article.sections)) {
        for (const [, href] of section.body.matchAll(/\]\((\/[^)]*)\)/g)) {
          expect(
            routes.some(
              (route) =>
                href === route ||
                href.startsWith(`${route}/`) ||
                href.startsWith(`${route}?`),
            ),
            `${slug}.${id}: ${href}`,
          ).toBe(true);
          const guide = href.match(/^\/about\/guides\/([^?]+)/)?.[1];
          if (guide) expect(isGuideSlug(guide), href).toBe(true);
        }
      }
    }
  });

  it("guides.json has no article or section the registry does not show", () => {
    expect(Object.keys(articles).sort()).toEqual([...GUIDE_SLUGS].sort());
    for (const guide of GUIDES) {
      expect(Object.keys(articles[guide.slug].sections).sort()).toEqual(
        guide.sections.map((section) => section.id).sort(),
      );
    }
  });

  it("section ids are unique per article and valid ?s= values", () => {
    for (const guide of GUIDES) {
      const ids = guide.sections.map((section) => section.id);
      expect(new Set(ids).size, guide.slug).toBe(ids.length);
      for (const id of ids)
        expect(validateGuideSearch({ s: id })).toEqual({ s: id });
    }
  });

  it("every link has a label", () => {
    for (const guide of GUIDES) {
      for (const link of guide.links) {
        expect(get(he, `links.${link.id}`), link.id).toMatch(/\S/);
      }
    }
  });

  it("every transaction-form flag points at a real flag and a real section", () => {
    for (const [labelKey, { target }] of Object.entries(FLAG_GUIDES)) {
      expect(get(transactionsHe, labelKey), labelKey).toMatch(/\S/);
      if (target.section) {
        const ids = getGuide(target.slug).sections.map((section) => section.id);
        expect(ids, labelKey).toContain(target.section);
      }
    }
  });

  it("body lists use the bullet the renderer expects", () => {
    for (const guide of GUIDES) {
      for (const section of Object.values(articles[guide.slug].sections)) {
        // A dash or star at line start would render as plain text.
        expect(section.body).not.toMatch(/(^|\n)[-*] /);
      }
    }
  });
});

describe("platform sections", () => {
  it("shows web-only sections on web and desktop-only sections on desktop", () => {
    const guide = getGuide("standing-orders");
    const web = visibleSections(guide, "web").map((section) => section.id);
    const desktop = visibleSections(guide, "desktop").map(
      (section) => section.id,
    );
    expect(web).toContain("when-created-web");
    expect(web).not.toContain("when-created-desktop");
    expect(desktop).toContain("when-created-desktop");
    expect(desktop).not.toContain("when-created-web");
  });

  it("marks only the assistant guide as needing the assistant", () => {
    expect(
      GUIDES.filter((guide) => guide.requiresAiAssistant).map(
        (guide) => guide.slug,
      ),
    ).toEqual(["ai-chat"]);
  });
});

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(
    ([key, child]) => flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("guides.json en parity with he", () => {
  it("en and he have the same keys", () => {
    const heKeys = flattenKeys(he).sort();
    const enKeys = flattenKeys(en).sort();
    expect(enKeys.filter((key) => !heKeys.includes(key)), "only in en").toEqual([]);
    expect(heKeys.filter((key) => !enKeys.includes(key)), "only in he").toEqual([]);
    expect(enKeys).toEqual(heKeys);
  });
});

describe("search params", () => {
  it("accepts only known values", () => {
    expect(validateGuideSearch({ s: "<script>" })).toEqual({});
    expect(validateGuideSearch({ s: 3 })).toEqual({});
    expect(validateHalachaSearch({ tab: "expenses" })).toEqual({
      tab: "expenses",
    });
    expect(validateHalachaSearch({ tab: "nope" })).toEqual({});
  });

  it("recognises slugs", () => {
    expect(isGuideSlug("import")).toBe(true);
    expect(isGuideSlug("imports")).toBe(false);
  });
});

describe("hidden privacy guide", () => {
  it("is not listed, but stays in the registry", () => {
    expect(LISTED_GUIDES.map((guide) => guide.slug)).not.toContain("privacy");
    expect(GUIDES.map((guide) => guide.slug)).toContain("privacy");
    expect(GUIDE_SLUGS).toContain("privacy");
    expect(getGuide("privacy").hidden).toBe(true);
  });

  it("hides only the privacy guide", () => {
    expect(GUIDES.filter((guide) => guide.hidden).map((guide) => guide.slug)).toEqual(
      ["privacy"],
    );
    expect(LISTED_GUIDES).toHaveLength(GUIDES.length - 1);
  });

  it("keeps its content in he and en so it can come back", () => {
    for (const locale of [he, en]) {
      const article = (locale.articles as Record<string, Article>).privacy;
      expect(article.title).toMatch(/\S/);
      expect(Object.keys(article.sections).sort()).toEqual(
        getGuide("privacy")
          .sections.map((section) => section.id)
          .sort(),
      );
    }
  });

  it("no listed guide links to the hidden guide", () => {
    for (const locale of [he, en]) {
      expect(JSON.stringify(locale)).not.toContain("/about/guides/privacy");
    }
  });

  it("vercel.json 301-redirects its URL to the guides list", () => {
    expect(vercel.redirects).toContainEqual({
      source: "/about/guides/privacy",
      destination: "/about/guides",
      statusCode: 301,
    });
  });

  it("vercel.json also 301-redirects the trailing-slash URL", () => {
    expect(vercel.redirects).toContainEqual({
      source: "/about/guides/privacy/",
      destination: "/about/guides",
      statusCode: 301,
    });
  });
});
