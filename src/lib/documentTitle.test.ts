// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import landingEn from "../../public/locales/en/landing.json";
import landingHe from "../../public/locales/he/landing.json";
import {
  APP_DOCUMENT_TITLES,
  resolveDocumentTitle,
  syncDocumentTitle,
} from "./documentTitle";

describe("documentTitle", () => {
  const originalTitle = document.title;

  beforeEach(() => {
    document.title = "initial-title";
  });

  afterEach(() => {
    document.title = originalTitle;
  });

  it("matches existing landing meta.title metadata for both languages", () => {
    expect(APP_DOCUMENT_TITLES.he).toBe(landingHe.meta.title);
    expect(APP_DOCUMENT_TITLES.en).toBe(landingEn.meta.title);
  });

  it("keeps the exact Hebrew index.html title for he", () => {
    expect(resolveDocumentTitle("he")).toBe("Ten10 - ניהול מעשרות חכם");
  });

  it("uses English landing meta.title for en", () => {
    expect(resolveDocumentTitle("en")).toBe(landingEn.meta.title);
  });

  it("treats regional English codes as English", () => {
    expect(resolveDocumentTitle("en-US")).toBe(APP_DOCUMENT_TITLES.en);
  });

  it("falls back to Hebrew for unknown or empty language", () => {
    expect(resolveDocumentTitle("fr")).toBe(APP_DOCUMENT_TITLES.he);
    expect(resolveDocumentTitle("")).toBe(APP_DOCUMENT_TITLES.he);
    expect(resolveDocumentTitle(undefined)).toBe(APP_DOCUMENT_TITLES.he);
    expect(resolveDocumentTitle(null)).toBe(APP_DOCUMENT_TITLES.he);
  });

  describe("initialization", () => {
    it("sets Hebrew title when i18n initializes to he", () => {
      syncDocumentTitle("he");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.he);
    });

    it("sets English title when i18n initializes to en", () => {
      syncDocumentTitle("en");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.en);
    });
  });

  describe("language switch", () => {
    it("updates document.title immediately when switching he → en", () => {
      syncDocumentTitle("he");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.he);

      syncDocumentTitle("en");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.en);
    });

    it("updates document.title immediately when switching en → he", () => {
      syncDocumentTitle("en");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.en);

      syncDocumentTitle("he");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.he);
    });

    it("restores the correct title across a simulated reload sequence", () => {
      // Session 1: user ends on English
      syncDocumentTitle("en");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.en);

      // Reload: index.html restores the Hebrew default before React boots
      document.title = "Ten10 - ניהול מעשרות חכם";
      expect(document.title).toBe(APP_DOCUMENT_TITLES.he);

      // i18n re-initializes from stored language (en)
      syncDocumentTitle("en");
      expect(document.title).toBe(APP_DOCUMENT_TITLES.en);
    });
  });
});
