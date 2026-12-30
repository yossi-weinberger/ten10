// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getPlatformMock, invokeMock } = vi.hoisted(() => ({
  getPlatformMock: vi.fn(),
  invokeMock: vi.fn(),
}));

vi.mock("@/lib/platformManager", () => ({
  getPlatform: getPlatformMock,
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
}));

import { copyTextToClipboard } from "./copy-to-clipboard";

const FAKE_TEXT = "clipboard-helper-fixture";

describe("copyTextToClipboard", () => {
  const writeTextMock = vi.fn();

  beforeEach(() => {
    getPlatformMock.mockReset();
    invokeMock.mockReset();
    writeTextMock.mockReset();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses navigator.clipboard.writeText on web and resolves after a confirmed copy", async () => {
    getPlatformMock.mockReturnValue("web");
    writeTextMock.mockResolvedValue(undefined);

    await expect(copyTextToClipboard(FAKE_TEXT)).resolves.toBeUndefined();

    expect(writeTextMock).toHaveBeenCalledWith(FAKE_TEXT);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("rejects when web clipboard write fails", async () => {
    getPlatformMock.mockReturnValue("web");
    writeTextMock.mockRejectedValue(new Error("denied"));

    await expect(copyTextToClipboard(FAKE_TEXT)).rejects.toThrow("denied");
  });

  it("rejects when the web Clipboard API is unavailable", async () => {
    getPlatformMock.mockReturnValue("web");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });

    await expect(copyTextToClipboard(FAKE_TEXT)).rejects.toThrow(
      "Clipboard API is unavailable",
    );
  });

  it("invokes the native copy_to_clipboard command on desktop", async () => {
    getPlatformMock.mockReturnValue("desktop");
    invokeMock.mockResolvedValue(undefined);

    await expect(copyTextToClipboard(FAKE_TEXT)).resolves.toBeUndefined();

    expect(invokeMock).toHaveBeenCalledWith("copy_to_clipboard", {
      text: FAKE_TEXT,
    });
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it("rejects when the desktop copy command fails", async () => {
    getPlatformMock.mockReturnValue("desktop");
    invokeMock.mockRejectedValue(new Error("native copy failed"));

    await expect(copyTextToClipboard(FAKE_TEXT)).rejects.toThrow(
      "native copy failed",
    );
  });
});
