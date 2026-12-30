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
  setupLockMock,
  toastErrorMock,
  toastSuccessMock,
} = vi.hoisted(() => ({
  copyTextToClipboardMock: vi.fn(),
  setupLockMock: vi.fn(),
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
  setupLock: setupLockMock,
  unlock: vi.fn(),
  verifyRecoveryKey: vi.fn(),
  resetVaultWithNewPassword: vi.fn(),
  removeVaultAndRecoveryKeyOnly: vi.fn(),
}));

vi.mock("@/lib/data-layer", () => ({
  clearAllData: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock("@/components/layout/AuthLayout", () => ({
  AuthLayout: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

vi.mock("@/components/layout/AppLoader", () => ({
  default: () => <div>loading</div>,
}));

import { DesktopLockScreen } from "./DesktopLockScreen";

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

async function openRecoveryKeyScreen() {
  render(<DesktopLockScreen isFirstTime onUnlocked={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("passwordPlaceholder"), {
    target: { value: "pw" },
  });
  fireEvent.change(screen.getByLabelText("confirmPasswordPlaceholder"), {
    target: { value: "pw" },
  });
  fireEvent.click(screen.getByRole("button", { name: "setupButton" }));
  await screen.findByText(FAKE_RECOVERY_KEY);
}

describe("DesktopLockScreen recovery key copy", () => {
  let consoleSpies: ReturnType<typeof spyOnConsole>;

  beforeEach(() => {
    copyTextToClipboardMock.mockReset();
    setupLockMock.mockReset();
    toastErrorMock.mockReset();
    toastSuccessMock.mockReset();
    setupLockMock.mockResolvedValue({ recoveryKey: FAKE_RECOVERY_KEY });
    consoleSpies = spyOnConsole();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("toasts success only after a confirmed copy", async () => {
    copyTextToClipboardMock.mockResolvedValue(undefined);
    await openRecoveryKeyScreen();

    fireEvent.click(screen.getByRole("button", { name: "copyKey" }));

    await waitFor(() => {
      expect(copyTextToClipboardMock).toHaveBeenCalledWith(FAKE_RECOVERY_KEY);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith("keyCopied");
    expect(toastErrorMock).not.toHaveBeenCalled();
    expectFakeKeyNeverLogged(consoleSpies);
  }, 15000);

  it("toasts the copy error and not success when copy fails", async () => {
    copyTextToClipboardMock.mockRejectedValue(new Error("copy failed"));
    await openRecoveryKeyScreen();

    fireEvent.click(screen.getByRole("button", { name: "copyKey" }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("contact:desktop.copyError");
    });
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "copyKey" })).toBeInTheDocument();
    expectFakeKeyNeverLogged(consoleSpies);
  }, 15000);
});
