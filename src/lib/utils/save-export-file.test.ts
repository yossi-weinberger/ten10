// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getPlatformMock, saveMock, writeFileMock } = vi.hoisted(() => ({
  getPlatformMock: vi.fn(),
  saveMock: vi.fn(),
  writeFileMock: vi.fn(),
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

import {
  EXPORT_DESKTOP_SAVE_CANCELLED,
  saveOrDownloadExportedFile,
} from "./save-export-file";

const sampleBytes = new Uint8Array([1, 2, 3, 4]);
const filters = [{ name: "CSV", extensions: ["csv"] }];

describe("EXPORT_DESKTOP_SAVE_CANCELLED", () => {
  it("exposes the cancelled-dialog sentinel string", () => {
    expect(EXPORT_DESKTOP_SAVE_CANCELLED).toBe(
      "__export_desktop_save_cancelled__"
    );
  });
});

describe("saveOrDownloadExportedFile (web)", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let click: ReturnType<typeof vi.fn>;
  let appendChild: ReturnType<typeof vi.spyOn>;
  let removeChild: ReturnType<typeof vi.spyOn>;
  let createElement: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    getPlatformMock.mockReturnValue("web");
    saveMock.mockReset();
    writeFileMock.mockReset();

    createObjectURL = vi.fn(() => "blob:mock-url");
    revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL,
      revokeObjectURL,
    });

    click = vi.fn();
    const link = {
      href: "",
      download: "",
      style: { visibility: "" },
      click,
    } as unknown as HTMLAnchorElement;

    createElement = vi
      .spyOn(document, "createElement")
      .mockReturnValue(link);
    appendChild = vi
      .spyOn(document.body, "appendChild")
      .mockImplementation((node) => node);
    removeChild = vi
      .spyOn(document.body, "removeChild")
      .mockImplementation((node) => node);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("downloads via an anchor click and returns true", async () => {
    const result = await saveOrDownloadExportedFile({
      bytes: sampleBytes,
      defaultFilename: "export.csv",
      filters,
      mimeType: "text/csv",
    });

    expect(result).toBe(true);
    expect(saveMock).not.toHaveBeenCalled();
    expect(writeFileMock).not.toHaveBeenCalled();

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toBe("text/csv");

    expect(createElement).toHaveBeenCalledWith("a");
    expect(appendChild).toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
    expect(removeChild).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
  });

  it("omits Blob type when mimeType is not provided", async () => {
    await saveOrDownloadExportedFile({
      bytes: sampleBytes,
      defaultFilename: "export.bin",
      filters,
    });

    const blobArg = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blobArg.type).toBe("");
  });

  it("sets the download attribute to the default filename", async () => {
    await saveOrDownloadExportedFile({
      bytes: sampleBytes,
      defaultFilename: "report.xlsx",
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });

    const link = createElement.mock.results[0]?.value as HTMLAnchorElement;
    expect(link.download).toBe("report.xlsx");
    expect(link.href).toBe("blob:mock-url");
    expect(link.style.visibility).toBe("hidden");
  });
});

describe("saveOrDownloadExportedFile (desktop / Tauri)", () => {
  beforeEach(() => {
    getPlatformMock.mockReturnValue("desktop");
    saveMock.mockReset();
    writeFileMock.mockReset();
    writeFileMock.mockResolvedValue(undefined);
  });

  it("writes bytes to the chosen path and returns true", async () => {
    saveMock.mockResolvedValue("/tmp/export.csv");

    const result = await saveOrDownloadExportedFile({
      bytes: sampleBytes,
      defaultFilename: "export.csv",
      filters,
      mimeType: "text/csv",
    });

    expect(result).toBe(true);
    expect(saveMock).toHaveBeenCalledWith({
      defaultPath: "export.csv",
      filters,
    });
    expect(writeFileMock).toHaveBeenCalledWith("/tmp/export.csv", sampleBytes);
  });

  it("returns false when the user cancels the save dialog", async () => {
    saveMock.mockResolvedValue(null);

    const result = await saveOrDownloadExportedFile({
      bytes: sampleBytes,
      defaultFilename: "export.csv",
      filters,
    });

    expect(result).toBe(false);
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("returns false when the save dialog resolves to an empty path", async () => {
    saveMock.mockResolvedValue("");

    const result = await saveOrDownloadExportedFile({
      bytes: sampleBytes,
      defaultFilename: "export.csv",
      filters,
    });

    expect(result).toBe(false);
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("propagates writeFile failures", async () => {
    saveMock.mockResolvedValue("/tmp/export.csv");
    writeFileMock.mockRejectedValue(new Error("disk full"));

    await expect(
      saveOrDownloadExportedFile({
        bytes: sampleBytes,
        defaultFilename: "export.csv",
        filters,
      })
    ).rejects.toThrow("disk full");
  });
});
