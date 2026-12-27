// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
const checkUpdate = vi.hoisted(() => vi.fn());
const platform = vi.hoisted(() => vi.fn());
const relaunch = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({
  invoke,
}));

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: checkUpdate,
}));

vi.mock("@tauri-apps/plugin-os", () => ({
  platform,
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch,
}));

import {
  checkForUpdates,
  downloadAndInstallUpdate,
  getCurrentVersion,
  getVersionInfo,
  isDesktopPlatform,
  isUpdateRelaunchRequiredError,
  UpdateRelaunchRequiredError,
} from "./updater.service";

function enableDesktop(): void {
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    value: {},
    configurable: true,
    writable: true,
  });
}

function disableDesktop(): void {
  Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
}

describe("updater.service", () => {
  beforeEach(() => {
    invoke.mockReset();
    checkUpdate.mockReset();
    platform.mockReset();
    relaunch.mockReset();
    platform.mockResolvedValue("windows");
    relaunch.mockResolvedValue(undefined);
    disableDesktop();
    vi.stubEnv("VITE_APP_VERSION", "0.8.0");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    disableDesktop();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("isDesktopPlatform", () => {
    it("returns false on web", () => {
      expect(isDesktopPlatform()).toBe(false);
    });

    it("returns true when Tauri internals are present", () => {
      enableDesktop();
      expect(isDesktopPlatform()).toBe(true);
    });
  });

  describe("getCurrentVersion", () => {
    it("falls back to VITE_APP_VERSION on web", async () => {
      await expect(getCurrentVersion()).resolves.toBe("0.8.0");
      expect(invoke).not.toHaveBeenCalled();
    });

    it("falls back to 0.0.0 when the env version is missing on web", async () => {
      vi.stubEnv("VITE_APP_VERSION", "");
      await expect(getCurrentVersion()).resolves.toBe("0.0.0");
    });

    it("reads the version from Tauri on desktop", async () => {
      enableDesktop();
      invoke.mockResolvedValue("0.8.1");

      await expect(getCurrentVersion()).resolves.toBe("0.8.1");
      expect(invoke).toHaveBeenCalledWith("get_app_version");
    });

    it("falls back to VITE_APP_VERSION when the desktop invoke fails", async () => {
      enableDesktop();
      invoke.mockRejectedValue(new Error("bridge down"));

      await expect(getCurrentVersion()).resolves.toBe("0.8.0");
    });
  });

  describe("checkForUpdates", () => {
    it("returns null on non-desktop platforms", async () => {
      await expect(checkForUpdates()).resolves.toBeNull();
      expect(checkUpdate).not.toHaveBeenCalled();
    });

    it("returns null when the app is already up to date", async () => {
      enableDesktop();
      checkUpdate.mockResolvedValue(null);

      await expect(checkForUpdates()).resolves.toBeNull();
      expect(checkUpdate).toHaveBeenCalledTimes(1);
    });

    it("returns update metadata when a newer release exists", async () => {
      enableDesktop();
      checkUpdate.mockResolvedValue({
        version: "0.9.0",
        date: "2026-06-01T10:00:00.000Z",
        body: "Synthetic notes",
      });

      await expect(checkForUpdates()).resolves.toEqual({
        version: "0.9.0",
        date: "2026-06-01T10:00:00.000Z",
        body: "Synthetic notes",
      });
    });

    it("fills a date when the updater omits one", async () => {
      enableDesktop();
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-07-04T08:30:00.000Z"));
      checkUpdate.mockResolvedValue({
        version: "1.0.0",
        date: undefined,
        body: undefined,
      });

      await expect(checkForUpdates()).resolves.toEqual({
        version: "1.0.0",
        date: "2026-07-04T08:30:00.000Z",
        body: undefined,
      });

      vi.useRealTimers();
    });

    it("wraps updater failures", async () => {
      enableDesktop();
      checkUpdate.mockRejectedValue(new Error("network offline"));

      await expect(checkForUpdates()).rejects.toThrow(
        "Update check failed: network offline",
      );
    });

    it("wraps non-Error updater failures", async () => {
      enableDesktop();
      checkUpdate.mockRejectedValue("boom");

      await expect(checkForUpdates()).rejects.toThrow(
        "Update check failed: Unknown error",
      );
    });
  });

  describe("downloadAndInstallUpdate", () => {
    it("rejects on non-desktop platforms", async () => {
      await expect(downloadAndInstallUpdate()).rejects.toThrow(
        "Update installation failed: Updates are only available on desktop",
      );
      expect(checkUpdate).not.toHaveBeenCalled();
    });

    it("rejects when no update is available", async () => {
      enableDesktop();
      checkUpdate.mockResolvedValue(null);

      await expect(downloadAndInstallUpdate()).rejects.toThrow(
        "Update installation failed: No update available",
      );
    });

    it("downloads and installs while handling progress events", async () => {
      enableDesktop();
      const downloadAndInstall = vi.fn(async (onProgress) => {
        onProgress({ event: "Started", data: { contentLength: 2048 } });
        onProgress({ event: "Progress", data: { chunkLength: 512 } });
        onProgress({ event: "Finished", data: {} });
        onProgress({ event: "Started", data: { contentLength: undefined } });
      });
      checkUpdate.mockResolvedValue({
        version: "0.9.5",
        date: "2026-06-10T00:00:00.000Z",
        downloadAndInstall,
      });

      await expect(downloadAndInstallUpdate()).resolves.toBeUndefined();
      expect(downloadAndInstall).toHaveBeenCalledTimes(1);
      expect(platform).toHaveBeenCalledTimes(1);
      expect(relaunch).not.toHaveBeenCalled();
    });

    it("relaunches on macOS after a successful install", async () => {
      enableDesktop();
      platform.mockResolvedValue("macos");
      const downloadAndInstall = vi.fn().mockResolvedValue(undefined);
      checkUpdate.mockResolvedValue({
        version: "0.9.7",
        date: "2026-06-14T00:00:00.000Z",
        downloadAndInstall,
      });

      await expect(downloadAndInstallUpdate()).resolves.toBeUndefined();
      expect(downloadAndInstall).toHaveBeenCalledTimes(1);
      expect(relaunch).toHaveBeenCalledTimes(1);
    });

    it("relaunches on Linux after a successful install", async () => {
      enableDesktop();
      platform.mockResolvedValue("linux");
      const downloadAndInstall = vi.fn().mockResolvedValue(undefined);
      checkUpdate.mockResolvedValue({
        version: "0.9.8",
        date: "2026-06-15T00:00:00.000Z",
        downloadAndInstall,
      });

      await expect(downloadAndInstallUpdate()).resolves.toBeUndefined();
      expect(relaunch).toHaveBeenCalledTimes(1);
    });

    it("does not relaunch on Windows after install", async () => {
      enableDesktop();
      platform.mockResolvedValue("windows");
      const downloadAndInstall = vi.fn().mockResolvedValue(undefined);
      checkUpdate.mockResolvedValue({
        version: "0.9.9",
        date: "2026-06-16T00:00:00.000Z",
        downloadAndInstall,
      });

      await expect(downloadAndInstallUpdate()).resolves.toBeUndefined();
      expect(downloadAndInstall).toHaveBeenCalledTimes(1);
      expect(relaunch).not.toHaveBeenCalled();
    });

    it("throws UpdateRelaunchRequiredError when macOS relaunch fails after install", async () => {
      enableDesktop();
      platform.mockResolvedValue("macos");
      relaunch.mockRejectedValue(new Error("relaunch denied"));
      checkUpdate.mockResolvedValue({
        version: "0.9.10",
        date: "2026-06-17T00:00:00.000Z",
        downloadAndInstall: vi.fn().mockResolvedValue(undefined),
      });

      const error = await downloadAndInstallUpdate().then(
        () => {
          throw new Error("expected UpdateRelaunchRequiredError");
        },
        (rejected: unknown) => rejected,
      );

      expect(error).toBeInstanceOf(UpdateRelaunchRequiredError);
      expect(isUpdateRelaunchRequiredError(error)).toBe(true);
      expect((error as Error).message).toContain("relaunch denied");
    });

    it("wraps install failures", async () => {
      enableDesktop();
      checkUpdate.mockResolvedValue({
        version: "0.9.6",
        date: "2026-06-11T00:00:00.000Z",
        downloadAndInstall: vi.fn().mockRejectedValue(new Error("signature invalid")),
      });

      await expect(downloadAndInstallUpdate()).rejects.toThrow(
        "Update installation failed: signature invalid",
      );
      expect(relaunch).not.toHaveBeenCalled();
    });
  });

  describe("UpdateRelaunchRequiredError", () => {
    it("is detected by the type guard", () => {
      const error = new UpdateRelaunchRequiredError(new Error("denied"));
      expect(isUpdateRelaunchRequiredError(error)).toBe(true);
      expect(isUpdateRelaunchRequiredError(new Error("denied"))).toBe(false);
    });
  });

  describe("getVersionInfo", () => {
    it("reports the current web version with no update", async () => {
      await expect(getVersionInfo()).resolves.toEqual({
        current: "0.8.0",
        updateAvailable: false,
      });
    });

    it("reports an available desktop update", async () => {
      enableDesktop();
      invoke.mockResolvedValue("0.8.0");
      checkUpdate.mockResolvedValue({
        version: "0.8.1",
        date: "2026-06-12T00:00:00.000Z",
        body: "patch",
      });

      await expect(getVersionInfo()).resolves.toEqual({
        current: "0.8.0",
        available: "0.8.1",
        updateAvailable: true,
      });
    });

    it("treats equal-looking versions as up to date when the updater returns null", async () => {
      enableDesktop();
      invoke.mockResolvedValue("0.8.0");
      checkUpdate.mockResolvedValue(null);

      await expect(getVersionInfo()).resolves.toEqual({
        current: "0.8.0",
        updateAvailable: false,
      });
    });

    it("keeps the current version when the update check fails", async () => {
      enableDesktop();
      invoke.mockResolvedValue("0.8.0");
      checkUpdate.mockRejectedValue(new Error("updater unreachable"));

      await expect(getVersionInfo()).resolves.toEqual({
        current: "0.8.0",
        updateAvailable: false,
      });
    });

    it("surfaces a pre-release available version from the updater", async () => {
      enableDesktop();
      invoke.mockResolvedValue("0.8.0");
      checkUpdate.mockResolvedValue({
        version: "0.9.0-beta.1",
        date: "2026-06-13T00:00:00.000Z",
      });

      await expect(getVersionInfo()).resolves.toEqual({
        current: "0.8.0",
        available: "0.9.0-beta.1",
        updateAvailable: true,
      });
    });
  });
});
