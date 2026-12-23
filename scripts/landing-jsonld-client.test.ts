// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  applyLandingCanonical,
  applyLandingJsonLd,
  isLandingCanonicalHref,
  LANDING_CANONICAL_HREF,
  landingJsonLdText,
  removeLandingCanonical,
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

const snapshotCanonicalHref = () => {
  const html = renderLandingHtml(readText("index.html"), he, en);
  const match = html.match(
    /<link rel="canonical" href="([^"]+)"\s*\/>/
  );
  if (!match) throw new Error("snapshot has no canonical");
  return match[1];
};

const ldJsonScripts = () =>
  Array.from(
    document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
  );

const canonicalLinks = () =>
  Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'));

const appendCanonical = (href: string) => {
  const link = document.createElement("link");
  link.setAttribute("rel", "canonical");
  link.setAttribute("href", href);
  document.head.appendChild(link);
  return link;
};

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

describe("landing canonical cleanup on the client", () => {
  it("LANDING_CANONICAL_HREF matches the snapshot canonical exactly", () => {
    expect(LANDING_CANONICAL_HREF).toBe(snapshotCanonicalHref());
    expect(LANDING_CANONICAL_HREF).toBe("https://ten10-app.com/landing");
  });

  it("isLandingCanonicalHref accepts the snapshot URL and /landing path forms", () => {
    expect(isLandingCanonicalHref(LANDING_CANONICAL_HREF)).toBe(true);
    expect(isLandingCanonicalHref("https://ten10-app.com/landing/")).toBe(true);
    expect(isLandingCanonicalHref("/landing")).toBe(true);
    expect(isLandingCanonicalHref("/landing/")).toBe(true);
  });

  it("isLandingCanonicalHref rejects unrelated canonicals", () => {
    expect(isLandingCanonicalHref("https://ten10-app.com/login")).toBe(false);
    expect(isLandingCanonicalHref("https://ten10-app.com/")).toBe(false);
    expect(isLandingCanonicalHref("/login")).toBe(false);
    expect(isLandingCanonicalHref("https://example.com/landing")).toBe(false);
    expect(isLandingCanonicalHref("")).toBe(false);
  });

  it("mount: reuses the snapshot landing canonical and keeps it while mounted", () => {
    const landing = appendCanonical(LANDING_CANONICAL_HREF);
    const cleanupCanonical = applyLandingCanonical(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0]).toBe(landing);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);

    cleanupCanonical();
  });

  it("language change: re-running the [t] JSON-LD effect keeps the landing canonical", () => {
    const landing = appendCanonical(LANDING_CANONICAL_HREF);
    const cleanupCanonical = applyLandingCanonical(document);
    const cleanupJsonLd = applyLandingJsonLd(document);

    // he <-> en only re-runs the [t] effect: JSON-LD is cleaned up and re-applied.
    // The canonical lives in a dedicated [] mount/unmount effect, so it stays.
    cleanupJsonLd();
    const cleanupJsonLdAfterLang = applyLandingJsonLd(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0]).toBe(landing);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);
    expect(ldJsonScripts()).toHaveLength(1);

    cleanupJsonLdAfterLang();
    cleanupCanonical();
  });

  it("unmount: removes the /landing canonical left by the static snapshot", () => {
    appendCanonical(LANDING_CANONICAL_HREF);
    const cleanupJsonLd = applyLandingJsonLd(document);
    const cleanupCanonical = applyLandingCanonical(document);

    cleanupJsonLd();
    cleanupCanonical();

    expect(canonicalLinks()).toHaveLength(0);
    expect(ldJsonScripts()).toHaveLength(0);
  });

  it("remount: restores the exact landing canonical after client-side back navigation", () => {
    appendCanonical(LANDING_CANONICAL_HREF);
    const firstMount = applyLandingCanonical(document);
    firstMount();
    expect(canonicalLinks()).toHaveLength(0);

    const remount = applyLandingCanonical(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(
      "https://ten10-app.com/landing"
    );

    remount();
    expect(canonicalLinks()).toHaveLength(0);
  });

  it("unmount: does not remove a non-landing canonical set by another route", () => {
    appendCanonical(LANDING_CANONICAL_HREF);
    const other = appendCanonical("https://ten10-app.com/login");

    removeLandingCanonical(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0]).toBe(other);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(
      "https://ten10-app.com/login"
    );
  });

  it("unmount: is a no-op when no landing canonical is present", () => {
    const other = appendCanonical("https://ten10-app.com/login");
    removeLandingCanonical(document);
    expect(canonicalLinks()).toEqual([other]);
  });
});
