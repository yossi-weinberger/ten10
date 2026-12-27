import { describe, expect, it } from "vitest";
import {
  HALACHA_CONTACT_EMAIL,
  HALACHA_LANDING_DISPLAY,
  HALACHA_LANDING_URL,
  type HalachaPrintBlock,
  type HalachaPrintChapter,
  type HalachaPrintModel,
  type PrintHighlight,
} from "./print-model";

function assertPrintHighlight(value: PrintHighlight): PrintHighlight {
  return value;
}

function buildBlock(
  overrides: Partial<HalachaPrintBlock> = {}
): HalachaPrintBlock {
  return {
    title: "Source",
    body: "Body text",
    ...overrides,
  };
}

function buildChapter(
  overrides: Partial<HalachaPrintChapter> = {}
): HalachaPrintChapter {
  return {
    id: "introduction",
    tabLabel: "Intro",
    title: "Introduction",
    description: "Short chapter",
    blocks: [buildBlock()],
    ...overrides,
  };
}

function buildModel(
  overrides: Partial<HalachaPrintModel> = {}
): HalachaPrintModel {
  return {
    language: "en",
    dir: "ltr",
    title: "Maaser Laws",
    subtitle: "A short booklet about maaser",
    bookletKind: "Halacha booklet",
    practiceLabel: "In practice",
    cautionLabel: "Caution",
    printedOn: "Printed on 2026-08-26",
    creditAuthor: "Written by Rabbi Example",
    creditApp: "Printed from Ten10",
    creditDetails: "Details:",
    landingLabel: "Landing page",
    emailLabel: "Contact",
    tocTitle: "Contents",
    chapters: [buildChapter()],
    ...overrides,
  };
}

describe("halacha print-model constants", () => {
  it("exports the public landing URL used by booklet links", () => {
    expect(HALACHA_LANDING_URL).toBe("https://ten10-app.com/landing");
    expect(HALACHA_LANDING_URL.startsWith("https://")).toBe(true);
    expect(() => new URL(HALACHA_LANDING_URL)).not.toThrow();
  });

  it("exports a display host/path that matches the landing URL", () => {
    const url = new URL(HALACHA_LANDING_URL);
    expect(HALACHA_LANDING_DISPLAY).toBe("ten10-app.com/landing");
    expect(HALACHA_LANDING_DISPLAY).toBe(`${url.host}${url.pathname}`);
    expect(HALACHA_LANDING_DISPLAY.includes("://")).toBe(false);
  });

  it("exports the public contact email", () => {
    expect(HALACHA_CONTACT_EMAIL).toBe("contact@ten10-app.com");
    expect(HALACHA_CONTACT_EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
  });
});

describe("halacha print-model shape contracts", () => {
  it("accepts the PrintHighlight union values used by boxed blocks", () => {
    expect(assertPrintHighlight("highlight")).toBe("highlight");
    expect(assertPrintHighlight("important")).toBe("important");
    expect(assertPrintHighlight(null)).toBeNull();
  });

  it("builds a valid LTR model with optional block fields omitted", () => {
    const model = buildModel({
      chapters: [
        buildChapter({
          blocks: [
            buildBlock({ title: "Plain", body: "No extras" }),
            buildBlock({
              title: "Numbered",
              body: "Has a number",
              number: "1",
              highlight: "highlight",
            }),
          ],
        }),
      ],
    });

    expect(model.dir).toBe("ltr");
    expect(model.language).toBe("en");
    expect(model.chapters).toHaveLength(1);
    expect(model.chapters[0]?.blocks).toHaveLength(2);
    expect(model.chapters[0]?.blocks[0]?.number).toBeUndefined();
    expect(model.chapters[0]?.blocks[0]?.highlight).toBeUndefined();
    expect(model.chapters[0]?.blocks[1]?.number).toBe("1");
    expect(model.chapters[0]?.blocks[1]?.highlight).toBe("highlight");
  });

  it("builds a valid RTL Hebrew model with empty chapters and FAQ id", () => {
    const model = buildModel({
      language: "he",
      dir: "rtl",
      title: "Halacha title",
      chapters: [
        buildChapter({
          id: "faq",
          tabLabel: "FAQ",
          title: "FAQ",
          description: "Questions",
          blocks: [],
        }),
      ],
    });

    expect(model.dir).toBe("rtl");
    expect(model.language).toBe("he");
    expect(model.chapters[0]?.id).toBe("faq");
    expect(model.chapters[0]?.blocks).toEqual([]);
  });

  it("keeps booklet credit and label fields as non-empty strings", () => {
    const model = buildModel();
    const stringFields: Array<keyof HalachaPrintModel> = [
      "title",
      "subtitle",
      "bookletKind",
      "practiceLabel",
      "cautionLabel",
      "printedOn",
      "creditAuthor",
      "creditApp",
      "creditDetails",
      "landingLabel",
      "emailLabel",
      "tocTitle",
    ];

    for (const key of stringFields) {
      const value = model[key];
      expect(typeof value).toBe("string");
      expect(String(value).length).toBeGreaterThan(0);
    }
  });

  it("allows multiple chapters with distinct ids for TOC pagination", () => {
    const model = buildModel({
      chapters: [
        buildChapter({ id: "introduction", tabLabel: "Intro" }),
        buildChapter({ id: "principles", tabLabel: "Principles" }),
        buildChapter({ id: "faq", tabLabel: "FAQ", blocks: [] }),
      ],
    });

    expect(model.chapters.map((chapter) => chapter.id)).toEqual([
      "introduction",
      "principles",
      "faq",
    ]);
    expect(new Set(model.chapters.map((chapter) => chapter.id)).size).toBe(3);
  });
});
