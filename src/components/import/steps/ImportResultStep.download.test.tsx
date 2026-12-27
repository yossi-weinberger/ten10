// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportResult } from "@/lib/import/import-session.types";
import { ImportResultStep } from "./ImportResultStep";

const saveOrDownloadExportedFile = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/utils/save-export-file", () => ({
  saveOrDownloadExportedFile,
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastError,
  },
}));

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}));

const multiErrorResult: ImportResult = {
  inserted: 0,
  failed: 2,
  skipped: 0,
  errors: [
    { code: "save_batch_failed", rowNumber: 2, detail: "bad date" },
    { code: "save_desktop_failed", rowNumber: 3, detail: "empty amount" },
  ],
};

describe("ImportResultStep error-report download", () => {
  beforeEach(() => {
    saveOrDownloadExportedFile.mockReset();
    saveOrDownloadExportedFile.mockResolvedValue(true);
    toastError.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("routes the error report through saveOrDownloadExportedFile", async () => {
    const user = userEvent.setup();
    render(
      <ImportResultStep
        result={multiErrorResult}
        onImportAnother={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "result.errorReport" }),
    );

    expect(saveOrDownloadExportedFile).toHaveBeenCalledTimes(1);
    const call = saveOrDownloadExportedFile.mock.calls[0]?.[0] as {
      bytes: Uint8Array;
      defaultFilename: string;
      filters: Array<{ name: string; extensions: string[] }>;
      mimeType?: string;
    };
    expect(call).toEqual(
      expect.objectContaining({
        defaultFilename: "import-errors.txt",
        filters: [{ name: "Text", extensions: ["txt"] }],
        mimeType: "text/plain;charset=utf-8",
      }),
    );
    expect(ArrayBuffer.isView(call.bytes)).toBe(true);
    expect(call.bytes.constructor.name).toBe("Uint8Array");
    expect(new TextDecoder().decode(call.bytes)).toBe(
      "code=save_batch_failed row=2 detail=bad date\ncode=save_desktop_failed row=3 detail=empty amount",
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it("treats desktop save-dialog cancellation as a silent no-op", async () => {
    saveOrDownloadExportedFile.mockResolvedValue(false);
    const user = userEvent.setup();
    render(
      <ImportResultStep
        result={multiErrorResult}
        onImportAnother={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "result.errorReport" }),
    );

    expect(saveOrDownloadExportedFile).toHaveBeenCalledTimes(1);
    expect(console.error).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows a toast and logs write failures without crashing the result UI", async () => {
    saveOrDownloadExportedFile.mockRejectedValue(new Error("disk full"));
    const user = userEvent.setup();
    render(
      <ImportResultStep
        result={multiErrorResult}
        onImportAnother={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "result.errorReport" }),
    );

    expect(console.error).toHaveBeenCalledWith(
      "Failed to download import error report:",
      expect.any(Error),
    );
    expect(toastError).toHaveBeenCalledWith("result.errorReportSaveError");
    expect(
      screen.getByRole("button", { name: "result.errorReport" }),
    ).toBeInTheDocument();
  });
});
