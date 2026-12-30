// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
}));

import { copyTextToClipboard } from "./copy-to-clipboard";

const FAKE_TEXT = "clipboard-helper-fixture";

function setTauriRuntime(enabled: boolean) {
  if (enabled) {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {},
    });
    return;
  }

  Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
}

describe("copyTextToClipboard", () => {
  const writeTextMock = vi.fn();

  beforeEach(() => {
    invokeMock.mockReset();
    writeTextMock.mockReset();
    setTauriRuntime(false);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
  });

  afterEach(() => {
    setTauriRuntime(false);
    vi.unstubAllGlobals();
  });

  it("uses navigator.clipboard.writeText on web and resolves after a confirmed copy", async () => {
    writeTextMock.mockResolvedValue(undefined);

    await expect(copyTextToClipboard(FAKE_TEXT)).resolves.toBeUndefined();

    expect(writeTextMock).toHaveBeenCalledWith(FAKE_TEXT);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("rejects when web clipboard write fails", async () => {
    writeTextMock.mockRejectedValue(new Error("denied"));

    await expect(copyTextToClipboard(FAKE_TEXT)).rejects.toThrow("denied");
  });

  it("rejects when the web Clipboard API is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });

    await expect(copyTextToClipboard(FAKE_TEXT)).rejects.toThrow(
      "Clipboard API is unavailable",
    );
  });

  it("invokes the native copy_to_clipboard command on desktop", async () => {
    setTauriRuntime(true);
    invokeMock.mockResolvedValue(undefined);

    await expect(copyTextToClipboard(FAKE_TEXT)).resolves.toBeUndefined();

    expect(invokeMock).toHaveBeenCalledWith("copy_to_clipboard", {
      text: FAKE_TEXT,
    });
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it("uses the native Tauri copy command on desktop while platform is still loading", async () => {
    // Locked desktop startup leaves getPlatform() at "loading" while Tauri is already injected.
    setTauriRuntime(true);
    invokeMock.mockResolvedValue(undefined);

    await expect(copyTextToClipboard(FAKE_TEXT)).resolves.toBeUndefined();

    expect(invokeMock).toHaveBeenCalledWith("copy_to_clipboard", {
      text: FAKE_TEXT,
    });
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it("rejects when the desktop copy command fails", async () => {
    setTauriRuntime(true);
    invokeMock.mockRejectedValue(new Error("native copy failed"));

    await expect(copyTextToClipboard(FAKE_TEXT)).rejects.toThrow(
      "native copy failed",
    );
  });
});
