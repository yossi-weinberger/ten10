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

const FAKE_RECOVERY_KEY = "TEST-RECOVERY-KEY-NOT-REAL";

const {
  copyTextToClipboardMock,
  generateRecoveryKeyMock,
  isDesktopLockEnabledMock,
  isUnlockedMock,
  toastErrorMock,
  toastSuccessMock,
} = vi.hoisted(() => ({
  copyTextToClipboardMock: vi.fn(),
  generateRecoveryKeyMock: vi.fn(),
  isDesktopLockEnabledMock: vi.fn(),
  isUnlockedMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
    warning: vi.fn(),
  },
}));

vi.mock("@/lib/copy-to-clipboard", () => ({
  copyTextToClipboard: copyTextToClipboardMock,
}));

vi.mock("@/lib/security/appLock.service", () => ({
  isDesktopLockEnabled: isDesktopLockEnabledMock,
  isUnlocked: isUnlockedMock,
  setupLock: vi.fn(),
  disableLock: vi.fn(),
  lockNow: vi.fn(),
  generateRecoveryKey: generateRecoveryKeyMock,
  changePassword: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import { AppLockSettingsCard } from "./AppLockSettingsCard";

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;

function spyOnConsole() {
  return CONSOLE_METHODS.map((method) => vi.spyOn(console, method));
}

function expectFakeKeyNeverLogged(
  spies: ReturnType<typeof spyOnConsole>,
): void {
  for (const spy of spies) {
    for (const args of spy.mock.calls) {
      expect(JSON.stringify(args)).not.toContain(FAKE_RECOVERY_KEY);
    }
  }
}

function stubMatchMedia() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

async function openRecoveryKeyDialog() {
  render(<AppLockSettingsCard />);
  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: "appLock.regenerateRecoveryKey" }),
    ).toBeEnabled();
  });
  fireEvent.click(
    screen.getByRole("button", { name: "appLock.regenerateRecoveryKey" }),
  );
  const confirmButtons = await screen.findAllByRole("button", {
    name: "appLock.regenerateRecoveryKey",
  });
  fireEvent.click(confirmButtons[confirmButtons.length - 1]);
  await screen.findByText(FAKE_RECOVERY_KEY);
}

describe("AppLockSettingsCard recovery key copy", () => {
  let consoleSpies: ReturnType<typeof spyOnConsole>;

  beforeEach(() => {
    copyTextToClipboardMock.mockReset();
    generateRecoveryKeyMock.mockReset();
    isDesktopLockEnabledMock.mockReset();
    isUnlockedMock.mockReset();
    toastErrorMock.mockReset();
    toastSuccessMock.mockReset();
    isDesktopLockEnabledMock.mockResolvedValue(true);
    isUnlockedMock.mockReturnValue(true);
    generateRecoveryKeyMock.mockResolvedValue(FAKE_RECOVERY_KEY);
    stubMatchMedia();
    consoleSpies = spyOnConsole();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("toasts success only after a confirmed copy", async () => {
    copyTextToClipboardMock.mockResolvedValue(undefined);
    await openRecoveryKeyDialog();
    toastSuccessMock.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "appLock.copyKey" }));

    await waitFor(() => {
      expect(copyTextToClipboardMock).toHaveBeenCalledWith(FAKE_RECOVERY_KEY);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("appLock.keyCopied");
    expect(toastErrorMock).not.toHaveBeenCalled();
    expectFakeKeyNeverLogged(consoleSpies);
  }, 15000);

  it("toasts the copy error and not success when copy fails", async () => {
    copyTextToClipboardMock.mockRejectedValue(new Error("copy failed"));
    await openRecoveryKeyDialog();
    toastSuccessMock.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "appLock.copyKey" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("contact:desktop.copyError");
    });
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expectFakeKeyNeverLogged(consoleSpies);
  }, 15000);
});
