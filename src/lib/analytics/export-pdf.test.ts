import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyticsPdfParams } from "./export-pdf";

const {
  toPngMock,
  getPlatformMock,
  saveMock,
  writeFileMock,
  embedPngMock,
  pdfSaveMock,
} = vi.hoisted(() => ({
  toPngMock: vi.fn(),
  getPlatformMock: vi.fn(),
  saveMock: vi.fn(),
  writeFileMock: vi.fn(),
  embedPngMock: vi.fn(),
  pdfSaveMock: vi.fn(),
}));

vi.mock("html-to-image", () => ({
  toPng: toPngMock,
}));

vi.mock("@/lib/payment-methods", () => ({
  formatPaymentMethod: (value: string) => value,
}));

vi.mock("@/lib/platformManager", () => ({
  getPlatform: getPlatformMock,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: saveMock,
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  writeFile: writeFileMock,
}));

vi.mock("@pdf-lib/fontkit", () => ({
  default: {},
}));

vi.mock("pdf-lib", () => {
  const page = {
    getSize: () => ({ width: 595.28, height: 841.89 }),
    drawText: vi.fn(),
    drawRectangle: vi.fn(),
    drawLine: vi.fn(),
    drawImage: vi.fn(),
  };
  return {
    rgb: () => ({ type: "RGB" }),
    PDFDocument: {
      create: async () => ({
        registerFontkit: vi.fn(),
        embedFont: async () => ({
          widthOfTextAtSize: () => 12,
        }),
        embedPng: embedPngMock,
        addPage: () => page,
        getPages: () => [page],
        save: pdfSaveMock,
      }),
    },
  };
});

import { generateAnalyticsPdf } from "./export-pdf";

const FAKE_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const PAYMENT_PNG = "data:image/png;base64,payment-chart-fake";

const CHART_IDS = [
  "pdf-chart-categories",
  "pdf-chart-payment",
  "pdf-chart-donations",
] as const;

function fakeParams(): AnalyticsPdfParams {
  return {
    categoryData: [{ category: "Groceries", total_amount: 10 }],
    paymentMethodData: [{ payment_method: "cash", total_amount: 10 }],
    recipientsData: [{ recipient: "Charity A", total_amount: 5 }],
    activeRecurring: [],
    recurringTotals: { expenses: 0, income: 0, donations: 0 },
    defaultCurrency: "ILS",
    language: "en",
    isRtl: false,
    displayRange: "Jan 2026",
    t: (key: string) => key,
    serverTotalIncome: 20,
    serverTotalExpenses: 10,
    prevIncome: 15,
    textInsights: ["Fake insight"],
  };
}

describe("generateAnalyticsPdf chart capture", () => {
  const chartNodes = new Map<string, HTMLElement>();
  let click: ReturnType<typeof vi.fn>;

  function mountCharts(ids: readonly string[] = CHART_IDS) {
    chartNodes.clear();
    for (const id of ids) {
      chartNodes.set(id, { id } as HTMLElement);
    }
  }

  beforeEach(() => {
    chartNodes.clear();
    toPngMock.mockReset();
    getPlatformMock.mockReset();
    saveMock.mockReset();
    writeFileMock.mockReset();
    embedPngMock.mockReset();
    pdfSaveMock.mockReset();

    getPlatformMock.mockReturnValue("web");
    toPngMock.mockResolvedValue(FAKE_PNG);
    embedPngMock.mockResolvedValue({ width: 100, height: 50 });
    pdfSaveMock.mockResolvedValue(new Uint8Array([1, 2, 3, 4]));

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      }))
    );

    click = vi.fn();
    const link = { href: "", download: "", click };
    vi.stubGlobal("document", {
      getElementById: (id: string) => chartNodes.get(id) ?? null,
      createElement: (tagName: string) => (tagName === "a" ? link : {}),
      body: {
        appendChild: vi.fn((node: unknown) => node),
        removeChild: vi.fn((node: unknown) => node),
      },
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake-pdf");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns zero failed charts and saves the PDF when every on-page chart captures", async () => {
    mountCharts();

    const result = await generateAnalyticsPdf(fakeParams());

    expect(result).toEqual({ saved: true, failedChartCount: 0 });
    expect(pdfSaveMock).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("still saves the PDF and counts a chart whose element exists but capture fails", async () => {
    mountCharts();
    toPngMock.mockImplementation(async (el: HTMLElement) => {
      if (el.id === "pdf-chart-payment") {
        throw new Error("capture failed");
      }
      return FAKE_PNG;
    });

    const result = await generateAnalyticsPdf(fakeParams());

    expect(result).toEqual({ saved: true, failedChartCount: 1 });
    expect(pdfSaveMock).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("does not count a chart whose DOM element is missing", async () => {
    mountCharts(["pdf-chart-categories", "pdf-chart-donations"]);

    const result = await generateAnalyticsPdf(fakeParams());

    expect(result).toEqual({ saved: true, failedChartCount: 0 });
    expect(
      toPngMock.mock.calls.every(([el]) => (el as HTMLElement).id !== "pdf-chart-payment")
    ).toBe(true);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("counts a chart that captures but fails to embed", async () => {
    mountCharts();
    toPngMock.mockImplementation(async (el: HTMLElement) => {
      if (el.id === "pdf-chart-payment") return PAYMENT_PNG;
      return FAKE_PNG;
    });
    embedPngMock.mockImplementation(async (dataUrl: string) => {
      if (dataUrl === PAYMENT_PNG) {
        throw new Error("embed failed");
      }
      return { width: 100, height: 50 };
    });

    const result = await generateAnalyticsPdf(fakeParams());

    expect(result.saved).toBe(true);
    expect(result.failedChartCount).toBe(1);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("returns saved false and does not write a file when the desktop save dialog is cancelled", async () => {
    mountCharts();
    getPlatformMock.mockReturnValue("desktop");
    saveMock.mockResolvedValue(null);

    const result = await generateAnalyticsPdf(fakeParams());

    expect(result.saved).toBe(false);
    expect(writeFileMock).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });
});
