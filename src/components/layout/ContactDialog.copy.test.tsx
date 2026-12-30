// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const COPIED_EMAIL = "halacha@ten10-app.com";

const {
  copyTextToClipboardMock,
  getDesktopClientInfoMock,
  toastErrorMock,
  toastSuccessMock,
} = vi.hoisted(() => ({
  copyTextToClipboardMock: vi.fn(),
  getDesktopClientInfoMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

vi.mock("@/contexts/PlatformContext", () => ({
  usePlatform: () => ({ platform: "desktop" }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock("@/lib/copy-to-clipboard", () => ({
  copyTextToClipboard: copyTextToClipboardMock,
}));

vi.mock("@/lib/data-layer/contact.service", () => ({
  getDesktopClientInfo: getDesktopClientInfoMock,
}));

vi.mock("@/components/features/contact", () => ({
  ContactModal: () => null,
}));

import { ContactDialog } from "./ContactDialog";

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;

function spyOnConsole() {
  return CONSOLE_METHODS.map((method) => vi.spyOn(console, method));
}

function expectCopiedTextNeverLogged(
  spies: ReturnType<typeof spyOnConsole>,
): void {
  for (const spy of spies) {
    for (const args of spy.mock.calls) {
      expect(JSON.stringify(args)).not.toContain(COPIED_EMAIL);
    }
  }
}

describe("ContactDialog clipboard copy", () => {
  let consoleSpies: ReturnType<typeof spyOnConsole>;

  beforeEach(() => {
    copyTextToClipboardMock.mockReset();
    getDesktopClientInfoMock.mockReset();
    toastErrorMock.mockReset();
    toastSuccessMock.mockReset();
    getDesktopClientInfoMock.mockResolvedValue({
      os: "linux",
      osVersion: "1",
      arch: "x64",
      appVersion: "0.0.0",
    });
    consoleSpies = spyOnConsole();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("toasts the existing email success message after a confirmed copy", async () => {
    copyTextToClipboardMock.mockResolvedValue(undefined);
    render(<ContactDialog open onOpenChange={vi.fn()} />);

    const rabbiEmail = screen.getByDisplayValue(COPIED_EMAIL);
    const copyButton = rabbiEmail.parentElement?.querySelector("button");
    expect(copyButton).toBeTruthy();
    fireEvent.click(copyButton as HTMLButtonElement);

    await waitFor(() => {
      expect(copyTextToClipboardMock).toHaveBeenCalledWith(COPIED_EMAIL);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("desktop.copySuccess.email");
    expect(toastErrorMock).not.toHaveBeenCalled();
    expectCopiedTextNeverLogged(consoleSpies);
  });

  it("toasts the existing copy error and not success when copy fails", async () => {
    copyTextToClipboardMock.mockRejectedValue(new Error("copy failed"));
    render(<ContactDialog open onOpenChange={vi.fn()} />);

    const rabbiEmail = screen.getByDisplayValue(COPIED_EMAIL);
    const copyButton = rabbiEmail.parentElement?.querySelector("button");
    expect(copyButton).toBeTruthy();
    fireEvent.click(copyButton as HTMLButtonElement);

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("desktop.copyError");
    });
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expectCopiedTextNeverLogged(consoleSpies);
  });
});
