// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  applyLandingJsonLd,
  landingJsonLdText,
} from "../src/lib/seo/landingJsonLdClient";
import {
  buildLandingJsonLd,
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

const snapshotScriptText = () => {
  const html = renderLandingHtml(readText("index.html"), he, en);
  const match = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  if (!match) throw new Error("snapshot has no JSON-LD");
  return match[1];
};

const ldJsonScripts = () =>
  Array.from(
    document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
  );

beforeEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("landing JSON-LD on the client", () => {
  it("serializes to exactly the snapshot's script content", () => {
    expect(landingJsonLdText()).toBe(snapshotScriptText());
    expect(landingJsonLdText()).toBe(
      serializeJsonLd(buildLandingJsonLd(readLandingContent(he), readLandingContent(en)))
    );
  });

  it("snapshot case: reuses the snapshot script and leaves its content byte-identical", () => {
    const snapshot = document.createElement("script");
    snapshot.type = "application/ld+json";
    snapshot.textContent = snapshotScriptText();
    document.head.appendChild(snapshot);

    const cleanup = applyLandingJsonLd(document);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0]).toBe(snapshot);
    expect(ldJsonScripts()[0].textContent).toBe(snapshotScriptText());

    cleanup();
    expect(ldJsonScripts()).toHaveLength(0);
  });

  it("client-navigation case: adds one script with the snapshot graph when none exists", () => {
    const cleanup = applyLandingJsonLd(document);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0].textContent).toBe(snapshotScriptText());

    cleanup();
    expect(ldJsonScripts()).toHaveLength(0);
  });

  it("replaces a stale landing schema and drops duplicate ld+json scripts", () => {
    for (const content of ['{"@type":"SoftwareApplication"}', "{}"]) {
      const stale = document.createElement("script");
      stale.type = "application/ld+json";
      stale.textContent = content;
      document.head.appendChild(stale);
    }

    applyLandingJsonLd(document);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0].textContent).toBe(snapshotScriptText());
  });

  it("leaves other head elements alone", () => {
    const other = document.createElement("script");
    other.type = "text/javascript";
    document.head.appendChild(other);
    const cleanup = applyLandingJsonLd(document);
    cleanup();
    expect(document.head.contains(other)).toBe(true);
  });
});
