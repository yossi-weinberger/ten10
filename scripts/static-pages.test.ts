import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  APP_SHELL_FILE,
  OG_IMAGE_URL,
  planStaticPages,
  type LandingLocale,
} from "../src/lib/seo/landingSnapshot";

const readText = (relative: string) =>
  readFileSync(resolve(process.cwd(), relative), "utf8");
const readLocale = (lang: string) =>
  JSON.parse(readText(`public/locales/${lang}/landing.json`)) as LandingLocale;

// The built dist/index.html keeps these head tags exactly as written in index.html.
const indexHtml = readText("index.html");
const pages = planStaticPages(indexHtml, readLocale("he"), readLocale("en"));

const countOf = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

describe("static pages written by a web build", () => {
  it("writes the root page, the landing page and the generic app shell", () => {
    expect(Object.keys(pages).sort()).toEqual(
      ["app-shell.html", "index.html", "landing/index.html"].sort()
    );
    expect(APP_SHELL_FILE).toBe("app-shell.html");
  });

  for (const [route, file] of [
    ["/", "index.html"],
    ["/landing", "landing/index.html"],
  ] as const) {
    describe(`curl-level HTML for ${route}`, () => {
      const html = pages[file];

      it("has exactly one h1 and real content before any JavaScript runs", () => {
        expect(countOf(html, /<h1[\s>]/g)).toBe(1);
        expect(html.length).toBeGreaterThan(20000);
        expect(html).toContain('<script type="application/ld+json">');
      });

      it("has an absolute 1200x630 og:image and twitter:image", () => {
        expect(OG_IMAGE_URL).toBe("https://ten10-app.com/og-image.png");
        expect(html).toContain(`<meta property="og:image" content="${OG_IMAGE_URL}" />`);
        expect(html).toContain(`<meta property="twitter:image" content="${OG_IMAGE_URL}" />`);
        expect(html).toContain('<meta property="og:image:width" content="1200" />');
        expect(html).toContain('<meta property="og:image:height" content="630" />');
        expect(html).toContain('<meta property="twitter:card" content="summary_large_image" />');
        expect(html).not.toMatch(/(?:og|twitter):image" content="\//);
      });

      it("names /landing as the canonical page", () => {
        expect(html).toContain('<link rel="canonical" href="https://ten10-app.com/landing" />');
      });
    });
  }

  it("serves the same bytes at / and /landing, so every visitor and crawler sees one page", () => {
    expect(pages["index.html"]).toBe(pages["landing/index.html"]);
  });

  it("keeps the app shell for every other route free of landing content", () => {
    const shell = pages[APP_SHELL_FILE];
    expect(shell).toBe(indexHtml);
    expect(countOf(shell, /<h1[\s>]/g)).toBe(0);
    expect(shell).not.toContain("application/ld+json");
    expect(shell).not.toContain("rel=\"canonical\"");
    expect(shell).toContain(`<meta property="og:image" content="${OG_IMAGE_URL}" />`);
    expect(shell).toContain(`<meta property="twitter:image" content="${OG_IMAGE_URL}" />`);
  });
});

describe("share preview image and routing", () => {
  it("public/og-image.png is a 1200x630 PNG", () => {
    const png = readFileSync(resolve(process.cwd(), "public/og-image.png"));
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("vercel.json sends app routes to the shell file and has no rewrite for / itself", () => {
    const { rewrites } = JSON.parse(readText("vercel.json")) as {
      rewrites: { source: string; destination: string }[];
    };
    expect(rewrites.at(-1)).toEqual({
      source: "/(.*)",
      destination: `/${APP_SHELL_FILE}`,
    });
    expect(rewrites.some((rule) => rule.source === "/")).toBe(false);
  });
});
