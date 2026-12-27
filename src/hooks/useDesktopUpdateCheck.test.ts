// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const checkForUpdates = vi.hoisted(() => vi.fn());
const downloadAndInstallUpdate = vi.hoisted(() => vi.fn());
const toastInfo = vi.hoisted(() => vi.fn());
const toastLoading = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());
const toastWarning = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
const loggerLog = vi.hoisted(() => vi.fn());
const loggerError = vi.hoisted(() => vi.fn());
const loadNamespaces = vi.hoisted(() => vi.fn());
const translate = vi.hoisted(() =>
  vi.fn((key: string, options?: { version?: string }) =>
    options?.version ? `${key}:${options.version}` : key,
  ),
);

vi.mock("@/lib/data-layer/updater.service", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/data-layer/updater.service")
  >("@/lib/data-layer/updater.service");
  return {
    ...actual,
    checkForUpdates,
    downloadAndInstallUpdate,
  };
});

vi.mock("sonner", () => ({
  toast: {
    info: toastInfo,
    loading: toastLoading,
    success: toastSuccess,
    warning: toastWarning,
    error: toastError,
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { loadNamespaces },
    t: translate,
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    log: loggerLog,
    error: loggerError,
    warn: vi.fn(),
  },
}));

import { UpdateRelaunchRequiredError } from "@/lib/data-layer/updater.service";
import { useDesktopUpdateCheck } from "./useDesktopUpdateCheck";

describe("useDesktopUpdateCheck", () => {
  beforeEach(() => {
    checkForUpdates.mockReset();
    downloadAndInstallUpdate.mockReset();
    toastInfo.mockReset();
    toastLoading.mockReset();
    toastSuccess.mockReset();
    toastWarning.mockReset();
    toastError.mockReset();
    loggerLog.mockReset();
    loggerError.mockReset();
    loadNamespaces.mockReset();
    translate.mockClear();

    loadNamespaces.mockResolvedValue(undefined);
    checkForUpdates.mockResolvedValue(null);
    downloadAndInstallUpdate.mockResolvedValue(undefined);
    toastLoading.mockReturnValue("toast-loading-id");
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("is a no-op on non-desktop platforms", async () => {
    renderHook(() => useDesktopUpdateCheck("web", true));

    await act(async () => {
      await Promise.resolve();
    });

    expect(checkForUpdates).not.toHaveBeenCalled();
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it("is a no-op while desktop init is incomplete", async () => {
    renderHook(() => useDesktopUpdateCheck("desktop", false));

    await act(async () => {
      await Promise.resolve();
    });

    expect(checkForUpdates).not.toHaveBeenCalled();
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it("is a no-op while the platform is still loading", async () => {
    renderHook(() => useDesktopUpdateCheck("loading", true));

    await act(async () => {
      await Promise.resolve();
    });

    expect(checkForUpdates).not.toHaveBeenCalled();
  });

  it("logs and skips the toast when the app is already up to date", async () => {
    checkForUpdates.mockResolvedValue(null);

    renderHook(() => useDesktopUpdateCheck("desktop", true));

    await waitFor(() => expect(loggerLog).toHaveBeenCalledWith("App is up to date"));
    expect(toastInfo).not.toHaveBeenCalled();
    expect(loadNamespaces).not.toHaveBeenCalled();
  });

  it("shows an install toast when an update is available", async () => {
    checkForUpdates.mockResolvedValue({
      version: "0.9.0",
      date: "2026-06-01T00:00:00.000Z",
      body: "Synthetic changelog",
    });

    renderHook(() => useDesktopUpdateCheck("desktop", true));

    await waitFor(() => expect(toastInfo).toHaveBeenCalledTimes(1));

    expect(loggerLog).toHaveBeenCalledWith("Update available: 0.9.0");
    expect(loadNamespaces).toHaveBeenCalledWith("settings");
    expect(toastInfo).toHaveBeenCalledWith(
      "versionInfo.updateAvailable:0.9.0",
      expect.objectContaining({
        duration: 15000,
        position: "top-center",
        action: expect.objectContaining({
          label: "versionInfo.installButton",
          onClick: expect.any(Function),
        }),
      }),
    );
  });

  it("uses the DEV force-update localStorage key instead of checking the updater", async () => {
    localStorage.setItem("ten10:forceUpdateToast", "9.9.9");

    renderHook(() => useDesktopUpdateCheck("desktop", true));

    await waitFor(() => expect(toastInfo).toHaveBeenCalledTimes(1));

    expect(checkForUpdates).not.toHaveBeenCalled();
    expect(loggerLog).toHaveBeenCalledWith("Update available: 9.9.9");
    expect(toastInfo).toHaveBeenCalledWith(
      "versionInfo.updateAvailable:9.9.9",
      expect.objectContaining({
        position: "top-center",
      }),
    );
  });

  it("installs an update from the toast action and reports success", async () => {
    checkForUpdates.mockResolvedValue({
      version: "0.9.1",
      date: "2026-06-02T00:00:00.000Z",
    });
    downloadAndInstallUpdate.mockResolvedValue(undefined);

    renderHook(() => useDesktopUpdateCheck("desktop", true));
    await waitFor(() => expect(toastInfo).toHaveBeenCalledTimes(1));

    const toastArgs = toastInfo.mock.calls[0]?.[1] as {
      action: { onClick: () => void };
    };

    await act(async () => {
      toastArgs.action.onClick();
      await Promise.resolve();
    });

    await waitFor(() => expect(downloadAndInstallUpdate).toHaveBeenCalledTimes(1));
    expect(toastLoading).toHaveBeenCalledWith("versionInfo.downloading");
    expect(toastSuccess).toHaveBeenCalledWith("versionInfo.installSuccess", {
      id: "toast-loading-id",
    });
    expect(toastError).not.toHaveBeenCalled();
  });

  it("reports install failures from the toast action", async () => {
    checkForUpdates.mockResolvedValue({
      version: "0.9.2",
      date: "2026-06-03T00:00:00.000Z",
    });
    downloadAndInstallUpdate.mockRejectedValue(new Error("disk full"));

    renderHook(() => useDesktopUpdateCheck("desktop", true));
    await waitFor(() => expect(toastInfo).toHaveBeenCalledTimes(1));

    const toastArgs = toastInfo.mock.calls[0]?.[1] as {
      action: { onClick: () => void };
    };

    await act(async () => {
      toastArgs.action.onClick();
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(loggerError).toHaveBeenCalledWith(
        "Failed to install update from toast:",
        expect.any(Error),
      ),
    );
    expect(toastError).toHaveBeenCalledWith("versionInfo.installError", {
      id: "toast-loading-id",
    });
    expect(toastWarning).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("asks the user to reopen manually when relaunch fails after install", async () => {
    checkForUpdates.mockResolvedValue({
      version: "0.9.3",
      date: "2026-06-03T12:00:00.000Z",
    });
    downloadAndInstallUpdate.mockRejectedValue(
      new UpdateRelaunchRequiredError(new Error("relaunch denied")),
    );

    renderHook(() => useDesktopUpdateCheck("desktop", true));
    await waitFor(() => expect(toastInfo).toHaveBeenCalledTimes(1));

    const toastArgs = toastInfo.mock.calls[0]?.[1] as {
      action: { onClick: () => void };
    };

    await act(async () => {
      toastArgs.action.onClick();
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(loggerError).toHaveBeenCalledWith(
        "Update installed but relaunch failed from toast:",
        expect.any(UpdateRelaunchRequiredError),
      ),
    );
    expect(toastWarning).toHaveBeenCalledWith("versionInfo.relaunchRequired", {
      id: "toast-loading-id",
    });
    expect(toastError).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("logs update-check failures without throwing", async () => {
    checkForUpdates.mockRejectedValue(new Error("updater offline"));

    renderHook(() => useDesktopUpdateCheck("desktop", true));

    await waitFor(() =>
      expect(loggerError).toHaveBeenCalledWith(
        "Failed to check for updates:",
        expect.any(Error),
      ),
    );
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it("does not show a toast after unmount cancels an in-flight check", async () => {
    let resolveCheck: (value: { version: string; date: string } | null) => void =
      () => undefined;
    checkForUpdates.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCheck = resolve;
        }),
    );

    const { unmount } = renderHook(() => useDesktopUpdateCheck("desktop", true));

    await act(async () => {
      await Promise.resolve();
    });
    unmount();

    await act(async () => {
      resolveCheck({ version: "1.0.0", date: "2026-06-04T00:00:00.000Z" });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(toastInfo).not.toHaveBeenCalled();
    expect(loadNamespaces).not.toHaveBeenCalled();
  });

  it("does not show a toast after unmount cancels during namespace load", async () => {
    let resolveNamespaces: () => void = () => undefined;
    checkForUpdates.mockResolvedValue({
      version: "1.1.0",
      date: "2026-06-05T00:00:00.000Z",
    });
    loadNamespaces.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveNamespaces = resolve;
        }),
    );

    const { unmount } = renderHook(() => useDesktopUpdateCheck("desktop", true));

    await waitFor(() => expect(loadNamespaces).toHaveBeenCalled());
    unmount();

    await act(async () => {
      resolveNamespaces();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(toastInfo).not.toHaveBeenCalled();
  });
});
