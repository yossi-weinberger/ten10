// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  LANDING_CANONICAL_HREF,
  applyLandingCanonical,
  applyLandingJsonLd,
  isLandingCanonicalHref,
  landingJsonLdText,
  removeLandingCanonical,
} from "./landingJsonLdClient";
import { LANDING_PATH, SITE_URL } from "./landingSnapshot";

const SYNTHETIC_JSON_LD = '{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Ten10 Synthetic"}]}';
const OTHER_JSON_LD = '{"@type":"Organization","name":"Other"}';

const ldJsonScripts = () =>
  Array.from(
    document.querySelectorAll<HTMLScriptElement>(
      'script[type="application/ld+json"]',
    ),
  );

const canonicalLinks = () =>
  Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'),
  );

const appendLdJson = (text: string) => {
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.textContent = text;
  document.head.appendChild(script);
  return script;
};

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

describe("landingJsonLdText", () => {
  it("returns a non-empty serialized JSON-LD string", () => {
    const text = landingJsonLdText();
    expect(text.length).toBeGreaterThan(0);
    expect(() => JSON.parse(text)).not.toThrow();
  });

  it("is stable across repeated calls", () => {
    expect(landingJsonLdText()).toBe(landingJsonLdText());
  });
});

describe("isLandingCanonicalHref", () => {
  it("accepts absolute and path forms of /landing", () => {
    expect(isLandingCanonicalHref(LANDING_CANONICAL_HREF)).toBe(true);
    expect(isLandingCanonicalHref(`${SITE_URL}${LANDING_PATH}/`)).toBe(true);
    expect(isLandingCanonicalHref("/landing")).toBe(true);
    expect(isLandingCanonicalHref("/landing/")).toBe(true);
    expect(isLandingCanonicalHref("  /landing  ")).toBe(true);
  });

  it("rejects unrelated hrefs and empty values", () => {
    expect(isLandingCanonicalHref("")).toBe(false);
    expect(isLandingCanonicalHref("   ")).toBe(false);
    expect(isLandingCanonicalHref("/login")).toBe(false);
    expect(isLandingCanonicalHref(`${SITE_URL}/`)).toBe(false);
    expect(isLandingCanonicalHref(`${SITE_URL}/login`)).toBe(false);
    expect(isLandingCanonicalHref("https://example.com/landing")).toBe(false);
    expect(isLandingCanonicalHref("not a url")).toBe(false);
  });
});

describe("applyLandingJsonLd injection and cleanup", () => {
  it("injects exactly one ld+json script when none exists", () => {
    const cleanup = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0].textContent).toBe(SYNTHETIC_JSON_LD);
    expect(ldJsonScripts()[0].type).toBe("application/ld+json");

    cleanup();
    expect(ldJsonScripts()).toHaveLength(0);
  });

  it("reuses an existing script and rewrites stale content", () => {
    const existing = appendLdJson(OTHER_JSON_LD);
    const cleanup = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0]).toBe(existing);
    expect(existing.textContent).toBe(SYNTHETIC_JSON_LD);

    cleanup();
    expect(ldJsonScripts()).toHaveLength(0);
  });

  it("drops duplicate ld+json scripts down to one", () => {
    appendLdJson(OTHER_JSON_LD);
    appendLdJson("{}");
    appendLdJson('{"stale":true}');

    applyLandingJsonLd(document, SYNTHETIC_JSON_LD);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0].textContent).toBe(SYNTHETIC_JSON_LD);
  });

  it("is idempotent when content already matches", () => {
    const existing = appendLdJson(SYNTHETIC_JSON_LD);
    const first = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);
    const second = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);

    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0]).toBe(existing);
    expect(ldJsonScripts()[0].textContent).toBe(SYNTHETIC_JSON_LD);

    second();
    expect(ldJsonScripts()).toHaveLength(0);
    first();
    expect(ldJsonScripts()).toHaveLength(0);
  });

  it("leaves non-ld+json head scripts untouched after cleanup", () => {
    const other = document.createElement("script");
    other.type = "text/javascript";
    other.textContent = "window.__synthetic = true;";
    document.head.appendChild(other);

    const cleanup = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);
    cleanup();

    expect(document.head.contains(other)).toBe(true);
    expect(other.textContent).toBe("window.__synthetic = true;");
  });

  it("defaults to landingJsonLdText when no text override is passed", () => {
    const cleanup = applyLandingJsonLd(document);
    expect(ldJsonScripts()).toHaveLength(1);
    expect(ldJsonScripts()[0].textContent).toBe(landingJsonLdText());
    cleanup();
  });
});

describe("applyLandingCanonical injection and cleanup", () => {
  it("creates the landing canonical when missing", () => {
    const cleanup = applyLandingCanonical(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);
    expect(LANDING_CANONICAL_HREF).toBe(`${SITE_URL}${LANDING_PATH}`);

    cleanup();
    expect(canonicalLinks()).toHaveLength(0);
  });

  it("reuses and normalizes an existing landing canonical href", () => {
    const link = appendCanonical("/landing/");
    const cleanup = applyLandingCanonical(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0]).toBe(link);
    expect(link.getAttribute("href")).toBe(LANDING_CANONICAL_HREF);

    cleanup();
    expect(canonicalLinks()).toHaveLength(0);
  });

  it("collapses duplicate landing canonicals to one", () => {
    appendCanonical(LANDING_CANONICAL_HREF);
    appendCanonical("/landing");
    appendCanonical(`${SITE_URL}/landing/`);

    applyLandingCanonical(document);

    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);
  });

  it("is idempotent across remounts", () => {
    const first = applyLandingCanonical(document);
    first();
    expect(canonicalLinks()).toHaveLength(0);

    const second = applyLandingCanonical(document);
    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);
    second();
    expect(canonicalLinks()).toHaveLength(0);
  });
});

describe("removeLandingCanonical", () => {
  it("removes only landing-owned canonicals", () => {
    appendCanonical(LANDING_CANONICAL_HREF);
    const other = appendCanonical(`${SITE_URL}/login`);

    removeLandingCanonical(document);

    expect(canonicalLinks()).toEqual([other]);
    expect(other.getAttribute("href")).toBe(`${SITE_URL}/login`);
  });

  it("is a no-op when no landing canonical is present", () => {
    const other = appendCanonical(`${SITE_URL}/about`);
    removeLandingCanonical(document);
    expect(canonicalLinks()).toEqual([other]);
  });
});

describe("JSON-LD and canonical coexistence", () => {
  it("cleans JSON-LD without removing the landing canonical", () => {
    const cleanupCanonical = applyLandingCanonical(document);
    const cleanupJsonLd = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);

    cleanupJsonLd();

    expect(ldJsonScripts()).toHaveLength(0);
    expect(canonicalLinks()).toHaveLength(1);
    expect(canonicalLinks()[0].getAttribute("href")).toBe(LANDING_CANONICAL_HREF);

    cleanupCanonical();
    expect(canonicalLinks()).toHaveLength(0);
  });

  it("leaves an unrelated route canonical when both cleanups run", () => {
    const other = appendCanonical(`${SITE_URL}/settings`);
    const cleanupCanonical = applyLandingCanonical(document);
    const cleanupJsonLd = applyLandingJsonLd(document, SYNTHETIC_JSON_LD);

    cleanupJsonLd();
    cleanupCanonical();

    expect(ldJsonScripts()).toHaveLength(0);
    expect(canonicalLinks()).toEqual([other]);
  });
});
