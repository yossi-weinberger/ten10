import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  PDFName,
  PDFPage,
  StandardFonts,
  type PDFFont,
} from "pdf-lib";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  HalachaPrintBlock,
  HalachaPrintChapter,
  HalachaPrintModel,
} from "./print-model";
import {
  HALACHA_CONTACT_EMAIL,
  HALACHA_LANDING_URL,
} from "./print-model";
import * as drawMixedRtlModule from "./draw-mixed-rtl";
import * as hebrewNumeralModule from "./hebrew-numeral";
import * as wrapPlainTextModule from "./wrap-plain-text";
import { renderHalachaBooklet } from "./write-halacha-booklet";

/** 1x1 PNG used only as fake logo bytes in unit tests. */
const TINY_PNG_BYTES = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
  ),
  (char) => char.charCodeAt(0)
);

afterEach(() => {
  vi.restoreAllMocks();
});

async function createBookletDoc(): Promise<{
  pdfDoc: PDFDocument;
  regular: PDFFont;
  bold: PDFFont;
}> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  return { pdfDoc, regular, bold };
}

function pageHasAnnots(page: PDFPage): boolean {
  return page.node.has(PDFName.of("Annots"));
}

function hasAsArray(
  value: unknown
): value is { asArray: () => unknown[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "asArray" in value &&
    typeof (value as { asArray: unknown }).asArray === "function"
  );
}

function hasLookup(
  value: unknown
): value is { lookup: (name: ReturnType<typeof PDFName.of>) => unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    "lookup" in value &&
    typeof (value as { lookup: unknown }).lookup === "function"
  );
}

function hasDecodeText(value: unknown): value is { decodeText: () => string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "decodeText" in value &&
    typeof (value as { decodeText: unknown }).decodeText === "function"
  );
}

function hasAsString(value: unknown): value is { asString: () => string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "asString" in value &&
    typeof (value as { asString: unknown }).asString === "function"
  );
}

function collectUriActions(pdfDoc: PDFDocument): string[] {
  const uris: string[] = [];
  for (let index = 0; index < pdfDoc.getPageCount(); index += 1) {
    const page = pdfDoc.getPage(index);
    if (!pageHasAnnots(page)) continue;
    const annots = page.node.lookup(PDFName.of("Annots"));
    if (!hasAsArray(annots)) continue;
    for (const ref of annots.asArray()) {
      const annot = pdfDoc.context.lookup(ref as never);
      if (!hasLookup(annot)) continue;
      const action = annot.lookup(PDFName.of("A"));
      if (!hasLookup(action)) continue;
      const uri = action.lookup(PDFName.of("URI"));
      if (hasDecodeText(uri)) {
        uris.push(uri.decodeText());
      } else if (hasAsString(uri)) {
        uris.push(uri.asString().replace(/^\//, "").replace(/#2F/gi, "/"));
      }
    }
  }
  return uris;
}

function collectDrawnText(): {
  texts: string[];
  spy: ReturnType<typeof vi.spyOn>;
} {
  const texts: string[] = [];
  const originalDrawText = PDFPage.prototype.drawText;
  const spy = vi
    .spyOn(PDFPage.prototype, "drawText")
    .mockImplementation(function mockDrawText(
      this: PDFPage,
      text: string,
      options?: Parameters<PDFPage["drawText"]>[1]
    ) {
      texts.push(text);
      return originalDrawText.call(this, text, options);
    });
  return { texts, spy };
}

function buildBlock(
  overrides: Partial<HalachaPrintBlock> = {}
): HalachaPrintBlock {
  return {
    title: "Plain title",
    body: "Plain body text for the booklet.",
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
    description: "A short chapter description.",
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
    subtitle: "A short booklet about maaser cash tithes",
    bookletKind: "Halacha booklet",
    practiceLabel: "In practice",
    cautionLabel: "Caution",
    printedOn: "Printed on 2026-08-26",
    creditAuthor: "Written by Rabbi Example",
    creditApp: "Printed from Ten10 maaser system",
    creditDetails: "Details:",
    landingLabel: "Landing page",
    emailLabel: "Contact",
    tocTitle: "Contents",
    chapters: [buildChapter()],
    ...overrides,
  };
}

describe("renderHalachaBooklet structure", () => {
  it("renders cover, TOC, and one chapter for a minimal LTR model", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(pdfDoc, regular, bold, buildModel());

    expect(pdfDoc.getPageCount()).toBe(3);
    expect(pageHasAnnots(pdfDoc.getPage(0))).toBe(true);
    expect(pageHasAnnots(pdfDoc.getPage(1))).toBe(true);
  });

  it("renders cover and TOC only when chapters are empty", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({ chapters: [] })
    );

    expect(pdfDoc.getPageCount()).toBe(2);
    expect(pageHasAnnots(pdfDoc.getPage(0))).toBe(true);
  });

  it("adds one chapter start page per chapter id", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({ id: "introduction", tabLabel: "Intro" }),
          buildChapter({ id: "principles", tabLabel: "Principles" }),
          buildChapter({
            id: "faq",
            tabLabel: "FAQ",
            title: "FAQ",
            blocks: [
              buildBlock({
                title: "Do I give 10%?",
                body: "Yes, that is the default rule.",
              }),
            ],
          }),
        ],
      })
    );

    expect(pdfDoc.getPageCount()).toBe(5);
  });

  it("survives save and reload with a stable page count", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(pdfDoc, regular, bold, buildModel());
    const pageCount = pdfDoc.getPageCount();
    const bytes = await pdfDoc.save();
    const reloaded = await PDFDocument.load(bytes);
    expect(reloaded.getPageCount()).toBe(pageCount);
  });
});

describe("renderHalachaBooklet links and credits", () => {
  it("embeds a URI link to the public landing URL on the cover", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(pdfDoc, regular, bold, buildModel());

    const uris = collectUriActions(pdfDoc);
    expect(uris).toContain(HALACHA_LANDING_URL);
  });

  it("draws the contact email on the cover via drawText", async () => {
    const { texts } = collectDrawnText();
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(pdfDoc, regular, bold, buildModel());

    expect(
      texts.some((text) => text.includes(HALACHA_CONTACT_EMAIL))
    ).toBe(true);
    expect(texts.some((text) => text.includes("Contact:"))).toBe(true);
  });
});

describe("renderHalachaBooklet markup sanitization", () => {
  it("strips bold and italic markers before wrapping and drawing", async () => {
    const stripSpy = vi.spyOn(wrapPlainTextModule, "stripPrintMarkup");
    const { texts } = collectDrawnText();
    const { pdfDoc, regular, bold } = await createBookletDoc();

    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        bookletKind: "**Halacha** booklet",
        tocTitle: "**Contents**",
        chapters: [
          buildChapter({
            tabLabel: "**Intro**",
            title: "**Introduction**",
            blocks: [
              buildBlock({
                title: "**Bold title**",
                body: "See *italic* and **bold** markers removed.",
              }),
            ],
          }),
        ],
      })
    );

    expect(stripSpy).toHaveBeenCalled();
    expect(
      stripSpy.mock.calls.some(([value]) => String(value).includes("**"))
    ).toBe(true);
    expect(texts.some((text) => text.includes("**"))).toBe(false);
    expect(texts.some((text) => text.includes("Bold title"))).toBe(true);
    expect(texts.some((text) => text.includes("italic"))).toBe(true);
    expect(texts.some((text) => text.includes("Contents"))).toBe(true);
  });

  it("unescapes leaked JSON quotes through stripPrintMarkup", async () => {
    const stripSpy = vi.spyOn(wrapPlainTextModule, "stripPrintMarkup");
    const { texts } = collectDrawnText();
    const { pdfDoc, regular, bold } = await createBookletDoc();

    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({
            blocks: [
              buildBlock({
                title: 'Gem\\"achim title',
                body: 'Funds from gem\\"achim groups.',
              }),
            ],
          }),
        ],
      })
    );

    expect(
      stripSpy.mock.calls.some(([value]) => String(value).includes('\\"'))
    ).toBe(true);
    expect(texts.some((text) => text.includes('\\"'))).toBe(false);
    expect(texts.some((text) => text.includes('Gem"achim'))).toBe(true);
  });
});

describe("renderHalachaBooklet block variants", () => {
  it("renders FAQ chapters without throwing for Q&A blocks", async () => {
    const { texts } = collectDrawnText();
    const { pdfDoc, regular, bold } = await createBookletDoc();

    expect(() =>
      renderHalachaBooklet(
        pdfDoc,
        regular,
        bold,
        buildModel({
          chapters: [
            buildChapter({
              id: "faq",
              tabLabel: "FAQ",
              title: "FAQ",
              description: "Common questions",
              blocks: [
                buildBlock({
                  title: "Question one?",
                  body: "Answer one.",
                }),
                buildBlock({
                  title: "Question two?",
                  body: "Answer two with https://ten10-app.com/landing",
                }),
              ],
            }),
          ],
        })
      )
    ).not.toThrow();

    expect(pdfDoc.getPageCount()).toBe(3);
    expect(texts).toContain("Question one?");
    expect(texts).toContain("Answer one.");
  });

  it("renders practice and caution highlight boxes with labels", async () => {
    const { texts } = collectDrawnText();
    const { pdfDoc, regular, bold } = await createBookletDoc();

    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({
            blocks: [
              buildBlock({
                title: "Practice item",
                body: "Do this regularly.",
                highlight: "highlight",
              }),
              buildBlock({
                title: "Caution item",
                body: "Be careful here.",
                highlight: "important",
              }),
            ],
          }),
        ],
      })
    );

    expect(pdfDoc.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(texts).toContain("Practice item");
    expect(texts).toContain("Caution item");
    expect(texts).toContain("In practice");
    expect(texts).toContain("Caution");
  });

  it("renders numbered titles for principle-style blocks", async () => {
    const { texts } = collectDrawnText();
    const { pdfDoc, regular, bold } = await createBookletDoc();

    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({
            id: "principles",
            tabLabel: "Principles",
            title: "Principles",
            blocks: [
              buildBlock({
                number: "1",
                title: "First principle",
                body: "Body for principle one.",
              }),
              buildBlock({
                number: "2",
                title: "Second principle",
                body: "Body for principle two.",
                highlight: "highlight",
              }),
            ],
          }),
        ],
      })
    );

    expect(texts).toContain("1");
    expect(texts).toContain("2");
    expect(texts).toContain("First principle");
    expect(texts).toContain("Second principle");
  });

  it("accepts chapters with empty blocks", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({
            blocks: [],
          }),
        ],
      })
    );
    expect(pdfDoc.getPageCount()).toBe(3);
  });
});

describe("renderHalachaBooklet RTL and logos", () => {
  it("renders a Hebrew-mode RTL booklet with landing URI and TOC links", async () => {
    // StandardFonts cannot encode Hebrew punctuation/glyphs used by RTL
    // footers. Stub mixed-RTL helpers so this unit test stays filesystem-free
    // while still exercising the language === "he" booklet path.
    vi.spyOn(hebrewNumeralModule, "toHebrewNumeral").mockImplementation((value) =>
      String(value)
    );
    vi.spyOn(drawMixedRtlModule, "measureMixedText").mockImplementation(
      (text) => text.length
    );
    vi.spyOn(drawMixedRtlModule, "drawMixedRtlText").mockImplementation(() => {
      return;
    });
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        language: "he",
        dir: "rtl",
        title: "Halacha booklet title",
        subtitle: "Subtitle in Hebrew mode",
        bookletKind: "Booklet",
        practiceLabel: "Practice",
        cautionLabel: "Caution",
        printedOn: "Printed on 26 August 2026",
        creditAuthor: "Author credit",
        creditApp: "Printed from Ten10",
        creditDetails: "Details:",
        landingLabel: "Landing",
        emailLabel: "Contact",
        tocTitle: "Contents",
        chapters: [
          buildChapter({
            tabLabel: "Intro",
            title: "Intro chapter",
            description: "Description",
            blocks: [
              buildBlock({
                title: "Source",
                body: "See Ten10 and https://ten10-app.com/landing",
              }),
            ],
          }),
        ],
      })
    );

    expect(pdfDoc.getPageCount()).toBe(3);
    expect(collectUriActions(pdfDoc)).toContain(HALACHA_LANDING_URL);
    expect(pageHasAnnots(pdfDoc.getPage(1))).toBe(true);
    expect(hebrewNumeralModule.toHebrewNumeral).toHaveBeenCalled();
    expect(drawMixedRtlModule.drawMixedRtlText).toHaveBeenCalled();
  });

  it("draws optional institute and app logos without changing page count", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    const institute = await pdfDoc.embedPng(TINY_PNG_BYTES);
    const app = await pdfDoc.embedPng(TINY_PNG_BYTES);
    const drawImageSpy = vi.spyOn(PDFPage.prototype, "drawImage");

    renderHalachaBooklet(pdfDoc, regular, bold, buildModel(), {
      institute,
      app,
    });

    expect(pdfDoc.getPageCount()).toBe(3);
    expect(drawImageSpy).toHaveBeenCalled();
  });
});

describe("renderHalachaBooklet pagination", () => {
  it("paginates long chapter bodies across additional pages", async () => {
    const longBody = Array.from({ length: 80 }, (_, index) =>
      `Paragraph ${index + 1}: ${"word ".repeat(24)}.`
    ).join(" ");

    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({
            blocks: [
              buildBlock({
                title: "Long section",
                body: longBody,
              }),
              buildBlock({
                title: "Boxed long section",
                body: longBody,
                highlight: "important",
                number: "3",
              }),
            ],
          }),
        ],
      })
    );

    expect(pdfDoc.getPageCount()).toBeGreaterThan(3);
  });

  it("does not leave an empty trailing chapter page after finalize", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    renderHalachaBooklet(
      pdfDoc,
      regular,
      bold,
      buildModel({
        chapters: [
          buildChapter({
            blocks: [
              buildBlock({
                title: "Short",
                body: "Enough content to mark the chapter page.",
              }),
            ],
          }),
        ],
      })
    );

    expect(pdfDoc.getPageCount()).toBe(3);
  });
});

describe("renderHalachaBooklet edge cases", () => {
  it("handles blank titles and bodies without throwing", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    expect(() =>
      renderHalachaBooklet(
        pdfDoc,
        regular,
        bold,
        buildModel({
          chapters: [
            buildChapter({
              title: "   ",
              description: "",
              blocks: [
                buildBlock({ title: "", body: "" }),
                buildBlock({ title: "   ", body: "   ", highlight: null }),
              ],
            }),
          ],
        })
      )
    ).not.toThrow();
    expect(pdfDoc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("returns void and mutates the provided PDFDocument in place", async () => {
    const { pdfDoc, regular, bold } = await createBookletDoc();
    const result = renderHalachaBooklet(pdfDoc, regular, bold, buildModel());
    expect(result).toBeUndefined();
    expect(pdfDoc.getPageCount()).toBeGreaterThan(0);
  });
});
