import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  landingJsonLdEn,
  landingJsonLdHe,
} from "../src/lib/seo/landingJsonLdData";
import { landingJsonLdText } from "../src/lib/seo/landingJsonLdClient";
import {
  buildLandingJsonLd,
  readLandingJsonLdSource,
  serializeJsonLd,
  type LandingLocale,
} from "../src/lib/seo/landingSnapshot";

const readLocale = (lang: string) =>
  JSON.parse(
    readFileSync(resolve(process.cwd(), `public/locales/${lang}/landing.json`), "utf8")
  ) as LandingLocale;

const pick = (locale: LandingLocale) => {
  const content = readLandingJsonLdSource(locale);
  return { description: content.description, faq: content.faq };
};

describe("client landing JSON-LD data copy", () => {
  it("matches the strings in public/locales/he/landing.json", () => {
    expect(pick(landingJsonLdHe)).toEqual(pick(readLocale("he")));
  });

  it("matches the strings in public/locales/en/landing.json", () => {
    expect(pick(landingJsonLdEn)).toEqual(pick(readLocale("en")));
  });

  it("produces the same serialized graph as the snapshot built from the locale files", () => {
    expect(landingJsonLdText()).toBe(
      serializeJsonLd(
        buildLandingJsonLd(
          readLandingJsonLdSource(readLocale("he")),
          readLandingJsonLdSource(readLocale("en"))
        )
      )
    );
  });
});
