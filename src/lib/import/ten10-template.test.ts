import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SAMPLE_ROWS_BY_LANG,
  TEMPLATE_COLUMN_LABELS,
} from "../../../supabase/functions/_shared/transaction-domain/parsing-aliases.ts";
import {
  TEN10_TEMPLATE_COLUMNS,
  TEN10_TEMPLATE_HEADERS,
  createTen10TemplateFile,
  downloadTemplateCsv,
  generateTemplateCsv,
} from "./ten10-template";

describe("TEN10_TEMPLATE_COLUMNS", () => {
  it("lists the downloadable template fields in stable order", () => {
    expect(TEN10_TEMPLATE_COLUMNS).toEqual([
      "date",
      "amount",
      "description",
      "currency",
      "type",
      "category",
      "recipient",
      "payment_method",
      "is_chomesh",
    ]);
  });
});

describe("TEN10_TEMPLATE_HEADERS", () => {
  it("maps every locale template label back to its target field", () => {
    for (const labels of Object.values(TEMPLATE_COLUMN_LABELS)) {
      for (const [field, label] of Object.entries(labels)) {
        expect(TEN10_TEMPLATE_HEADERS[label]).toBe(field);
      }
    }
  });

  it("recognizes English and Hebrew headers used by Ten10 templates", () => {
    expect(TEN10_TEMPLATE_HEADERS.date).toBe("date");
    expect(TEN10_TEMPLATE_HEADERS.amount).toBe("amount");
    expect(TEN10_TEMPLATE_HEADERS["תאריך"]).toBe("date");
    expect(TEN10_TEMPLATE_HEADERS["סכום"]).toBe("amount");
    expect(TEN10_TEMPLATE_HEADERS["נמען/משלם"]).toBe("recipient");
    expect(TEN10_TEMPLATE_HEADERS["חומש?"]).toBe("is_chomesh");
  });
});

describe("generateTemplateCsv", () => {
  it("defaults to English headers and sample rows", () => {
    const csv = generateTemplateCsv();
    const lines = csv.split("\n");
    const en = TEMPLATE_COLUMN_LABELS.en!;
    const expectedHeader = TEN10_TEMPLATE_COLUMNS.map(
      (col) => en[col] ?? col,
    ).join(",");

    expect(lines[0]).toBe(expectedHeader);
    expect(lines).toHaveLength(1 + SAMPLE_ROWS_BY_LANG.en!.length);
    expect(lines[1]).toContain("Monthly salary");
    expect(lines[2]).toContain("Grocery shopping");
    expect(lines[3]).toContain("Tzedaka");
  });

  it("uses Hebrew labels and samples when language is he", () => {
    const csv = generateTemplateCsv("he");
    const lines = csv.split("\n");
    const he = TEMPLATE_COLUMN_LABELS.he!;

    expect(lines[0]).toBe(
      TEN10_TEMPLATE_COLUMNS.map((col) => he[col] ?? col).join(","),
    );
    expect(lines[0]).toContain("תאריך");
    expect(lines[0]).toContain("נמען/משלם");
    expect(lines).toHaveLength(1 + SAMPLE_ROWS_BY_LANG.he!.length);
  });

  it("falls back to English for unsupported languages", () => {
    expect(generateTemplateCsv("fr")).toBe(generateTemplateCsv("en"));
    expect(generateTemplateCsv("")).toBe(generateTemplateCsv("en"));
  });

  it("emits one CSV cell per template column for every sample row", () => {
    const csv = generateTemplateCsv("en");
    const [, ...rows] = csv.split("\n");

    for (const [index, row] of rows.entries()) {
      const cells = row.split(",");
      expect(cells).toHaveLength(TEN10_TEMPLATE_COLUMNS.length);
      expect(cells[0]).toBe(SAMPLE_ROWS_BY_LANG.en![index]!.date);
      expect(cells[1]).toBe(SAMPLE_ROWS_BY_LANG.en![index]!.amount);
    }
  });

  it("joins headers and sample values without quoting when cells are plain", () => {
    const csv = generateTemplateCsv("en");
    expect(csv).not.toContain('"');
    expect(csv.split("\n")[0]).toBe(TEN10_TEMPLATE_COLUMNS.join(","));
    expect(csv).toBe(
      [
        TEN10_TEMPLATE_COLUMNS.join(","),
        ...SAMPLE_ROWS_BY_LANG.en!.map((row) =>
          TEN10_TEMPLATE_COLUMNS.map((col) => row[col] ?? "").join(","),
        ),
      ].join("\n"),
    );
  });
});

describe("createTen10TemplateFile", () => {
  it("returns a UTF-8 CSV File with a leading BOM", async () => {
    const file = createTen10TemplateFile("en");

    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("ten10-import-template.csv");
    expect(file.type).toBe("text/csv;charset=utf-8");

    // File.text() strips UTF-8 BOM in Node; assert bytes instead.
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(
      generateTemplateCsv("en"),
    );
  });

  it("defaults language to English", async () => {
    const file = createTen10TemplateFile();
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(
      generateTemplateCsv("en"),
    );
  });
});

describe("downloadTemplateCsv", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("downloads a BOM-prefixed CSV blob via a temporary anchor", () => {
    const click = vi.fn();
    const removeChild = vi.fn();
    const appendChild = vi.fn();
    const anchor = {
      href: "",
      download: "",
      click,
    };

    const createElement = vi.fn(() => anchor);
    const createObjectURL = vi.fn(() => "blob:template");
    const revokeObjectURL = vi.fn();

    vi.stubGlobal("document", {
      createElement,
      body: { appendChild, removeChild },
    });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    const blobSpy = vi
      .spyOn(globalThis, "Blob")
      .mockImplementation(function MockBlob(
        this: { parts: BlobPart[]; options?: BlobPropertyBag },
        parts?: BlobPart[],
        options?: BlobPropertyBag,
      ) {
        this.parts = parts ?? [];
        this.options = options;
        return this as unknown as Blob;
      } as unknown as typeof Blob);

    downloadTemplateCsv("he", "custom-template.csv");

    expect(createElement).toHaveBeenCalledWith("a");
    expect(anchor.download).toBe("custom-template.csv");
    expect(anchor.href).toBe("blob:template");
    expect(appendChild).toHaveBeenCalledWith(anchor);
    expect(click).toHaveBeenCalledTimes(1);
    expect(removeChild).toHaveBeenCalledWith(anchor);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:template");

    expect(blobSpy).toHaveBeenCalledTimes(1);
    const [parts, options] = blobSpy.mock.calls[0]!;
    expect(parts).toEqual(["\uFEFF" + generateTemplateCsv("he")]);
    expect(options).toEqual({ type: "text/csv;charset=utf-8;" });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("defaults language and filename", () => {
    const click = vi.fn();
    const anchor = { href: "", download: "", click };
    vi.stubGlobal("document", {
      createElement: vi.fn(() => anchor),
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    });
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:default"),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(globalThis, "Blob").mockImplementation(function MockBlob(
      this: { parts: BlobPart[]; options?: BlobPropertyBag },
      parts?: BlobPart[],
      options?: BlobPropertyBag,
    ) {
      this.parts = parts ?? [];
      this.options = options;
      return this as unknown as Blob;
    } as unknown as typeof Blob);

    downloadTemplateCsv();

    expect(anchor.download).toBe("ten10-import-template.csv");
    expect(click).toHaveBeenCalledTimes(1);
  });
});
