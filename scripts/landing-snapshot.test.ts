import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { features } from "../src/pages/landing/constants/features";
import { faqs } from "../src/pages/landing/constants/faqs";
import {
  GUIDES,
  LISTED_GUIDES,
} from "../src/lib/guides/registry";
import {
  buildLandingJsonLd,
  escapeHtml,
  landingFeatureKeys,
  readLandingContent,
  renderLandingHtml,
  serializeJsonLd,
  type LandingLocale,
} from "../src/lib/seo/landingSnapshot";

const readText = (relative: string) =>
  readFileSync(resolve(process.cwd(), relative), "utf8");
const readLocale = (lang: string) =>
  JSON.parse(readText(`public/locales/${lang}/landing.json`)) as LandingLocale;

const he = readLocale("he");
const en = readLocale("en");

// Mirrors the head of the built index.html (Vite keeps these tags as written).
const indexHtml = readText("index.html");

describe("landing snapshot content", () => {
  it("lists the same features as the landing page", () => {
    const pageKeys = features.map((feature) =>
      feature.titleKey.replace(/^features\.items\./, "").replace(/\.title$/, "")
    );
    expect([...landingFeatureKeys(he)].sort()).toEqual([...pageKeys].sort());
    expect([...landingFeatureKeys(en)].sort()).toEqual([...pageKeys].sort());
  });

  it("lists the same FAQ entries as the landing page", () => {
    expect(readLandingContent(he).faq.items).toHaveLength(faqs.length);
    expect(readLandingContent(en).faq.items).toHaveLength(faqs.length);
  });

  it("fails loudly when landing copy is missing", () => {
    expect(() => readLandingContent({})).toThrow(/landing snapshot/);
  });
});

describe("landing snapshot HTML", () => {
  const html = renderLandingHtml(indexHtml, he, en);

  it("sets title, description, canonical and og:url for /landing", () => {
    const content = readLandingContent(he);
    expect(html).toContain(`<title>${escapeHtml(content.title)}</title>`);
    expect(html).toContain(`content="${escapeHtml(content.description)}"`);
    expect(html).toContain('<link rel="canonical" href="https://ten10-app.com/landing" />');
    expect(html).toContain('<meta property="og:url" content="https://ten10-app.com/landing" />');
    expect(html).toContain('<html lang="he" dir="rtl">');
  });

  it("renders Hebrew and English copy inside #root, keeping the pre-loader outside it", () => {
    const rootStart = html.indexOf('<div id="root">');
    expect(html.indexOf('id="pre-loader"')).toBeLessThan(rootStart);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('<div lang="he" dir="rtl">');
    expect(html).toContain('<div lang="en" dir="ltr">');
    expect(html).toContain(escapeHtml(readLandingContent(en).faq.items[1].answer));
    expect(html).toContain(escapeHtml(readLandingContent(he).faq.items[1].answer));
  });

  it("keeps the app entry script and leaves app routes' index.html untouched", () => {
    expect(html).toContain('<script type="module" src="./src/main.tsx"></script>');
    expect(indexHtml).not.toContain("application/ld+json");
  });

  it("leaves out testimonials, stats and endorsement placeholders", () => {
    expect(html).not.toContain("[Rabbi Name]");
    expect(html).not.toContain("[שם הרב]");
    expect(html).not.toMatch(/Chaim K\./);
  });

  it("throws when index.html no longer has the expected shell", () => {
    expect(() => renderLandingHtml("<html></html>", he, en)).toThrow(/landing snapshot/);
  });
});

describe("landing JSON-LD", () => {
  const graph = (buildLandingJsonLd(readLandingContent(he), readLandingContent(en)) as {
    "@graph": Record<string, unknown>[];
  })["@graph"];
  const byType = (type: string) => graph.find((entry) => entry["@type"] === type);

  it("has Organization, SoftwareApplication and one FAQPage per language (he, en)", () => {
    expect(graph.map((entry) => entry["@type"])).toEqual([
      "Organization",
      "SoftwareApplication",
      "FAQPage",
      "FAQPage",
    ]);
    const faqLanguages = graph
      .filter((entry) => entry["@type"] === "FAQPage")
      .map((entry) => entry["inLanguage"]);
    expect(faqLanguages).toEqual(["he", "en"]);
  });

  it("puts the English FAQ questions and answers in the English FAQPage", () => {
    const englishFaq = graph.find(
      (entry) => entry["@type"] === "FAQPage" && entry["inLanguage"] === "en"
    ) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    const expected = readLandingContent(en).faq.items;
    expect(expected.length).toBeGreaterThan(0);
    expect(
      englishFaq.mainEntity.map((q) => ({ question: q.name, answer: q.acceptedAnswer.text }))
    ).toEqual(expected);
  });

  it("uses the real FAQ and invents no price, rating or review data", () => {
    const faq = byType("FAQPage") as { mainEntity: unknown[] };
    expect(faq.mainEntity).toHaveLength(faqs.length);
    const serialized = JSON.stringify(graph);
    expect(serialized).not.toMatch(/aggregateRating|ratingValue|reviewCount|"price"|offers/);
  });

  it("escapes < so the script tag cannot be closed from content", () => {
    expect(serializeJsonLd({ text: "</script><b>" })).not.toContain("<");
  });

  it("is valid JSON inside the rendered page", () => {
    const html = renderLandingHtml(indexHtml, he, en);
    const match = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
    expect(match).not.toBeNull();
    expect(() => JSON.parse(match![1])).not.toThrow();
  });
});

describe("static crawler files", () => {
  const robots = readText("public/robots.txt");
  const sitemap = readText("public/sitemap.xml");

  it("robots.txt names every requested crawler and references the sitemap", () => {
    for (const bot of [
      "GPTBot",
      "OAI-SearchBot",
      "ChatGPT-User",
      "ClaudeBot",
      "PerplexityBot",
      "Google-Extended",
      "Bingbot",
      "Googlebot",
      "*",
    ]) {
      expect(robots).toContain(`User-agent: ${bot}\n`);
    }
    expect(robots).toContain("Sitemap: https://ten10-app.com/sitemap.xml");
    expect(robots).toContain("Disallow: /login");
    expect(robots).toContain("Disallow: /settings");
  });

  it("sitemap lists only routes that robots.txt does not disallow", () => {
    const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain("https://ten10-app.com/landing");
    const disallowed = [...robots.matchAll(/^Disallow: (.*)$/gm)].map((m) => m[1]);
    for (const loc of locs) {
      const route = new URL(loc).pathname;
      expect(disallowed.some((rule) => route.startsWith(rule))).toBe(false);
    }
  });

  it("sitemap lists the guides hub and every active listed guide", () => {
    const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain("https://ten10-app.com/about/guides");
    for (const guide of LISTED_GUIDES) {
      expect(locs).toContain(`https://ten10-app.com/about/guides/${guide.slug}`);
    }
  });

  it("sitemap excludes every hidden guide", () => {
    const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    const hidden = GUIDES.filter((guide) => guide.hidden);
    expect(hidden.map((guide) => guide.slug)).toContain("privacy");
    for (const guide of hidden) {
      expect(locs).not.toContain(
        `https://ten10-app.com/about/guides/${guide.slug}`,
      );
    }
  });
});
