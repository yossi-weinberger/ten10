// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatFileSize,
  getVersionFromTag,
  useLatestRelease,
  type GitHubRelease,
} from "./useLatestRelease";

const GITHUB_API_URL =
  "https://api.github.com/repos/yossi-weinberger/ten10/releases/latest";
const CACHE_KEY = "ten10_latest_release";

function createAsset(
  name: string,
  overrides: Partial<GitHubRelease["assets"][number]> = {},
): GitHubRelease["assets"][number] {
  return {
    name,
    browser_download_url: `https://example.test/downloads/${name}`,
    size: 1024,
    download_count: 10,
    content_type: "application/octet-stream",
    ...overrides,
  };
}

function createRelease(
  overrides: Partial<GitHubRelease> = {},
): GitHubRelease {
  return {
    tag_name: "v0.8.0",
    name: "Ten10 0.8.0",
    published_at: "2026-03-15T12:00:00.000Z",
    body: "Synthetic release notes",
    assets: [
      createAsset("Ten10_0.8.0_x64_en-US.msi", { size: 45_000_000 }),
      createAsset("Ten10_0.8.0_x64-setup.exe", { size: 44_000_000 }),
      createAsset("Ten10_0.8.0_x64_en-US-with_webview2.exe", {
        size: 90_000_000,
      }),
      createAsset("Ten10_0.8.0_aarch64.dmg", { size: 50_000_000 }),
      createAsset("Ten10_0.8.0_amd64.AppImage", { size: 55_000_000 }),
      createAsset("Ten10_0.8.0_amd64.AppImage.sig"),
    ],
    ...overrides,
  };
}

function jsonResponse(body: unknown, init: { ok?: boolean; status?: number; statusText?: string } = {}) {
  const status = init.status ?? (init.ok === false ? 500 : 200);
  return {
    ok: init.ok ?? (status >= 200 && status < 300),
    status,
    statusText: init.statusText ?? (status >= 200 && status < 300 ? "OK" : "Error"),
    json: async () => body,
  };
}

describe("formatFileSize", () => {
  it("formats byte boundaries across units", () => {
    expect(formatFileSize(0)).toBe("0.0 B");
    expect(formatFileSize(512)).toBe("512.0 B");
    expect(formatFileSize(1024)).toBe("1.0 KB");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(1024 * 1024)).toBe("1.0 MB");
    expect(formatFileSize(45.2 * 1024 * 1024)).toBe("45.2 MB");
    expect(formatFileSize(1024 * 1024 * 1024)).toBe("1.0 GB");
  });

  it("stops at GB even for larger values", () => {
    expect(formatFileSize(5 * 1024 * 1024 * 1024)).toBe("5.0 GB");
  });
});

describe("getVersionFromTag", () => {
  it("strips a leading v prefix", () => {
    expect(getVersionFromTag("v0.8.0")).toBe("0.8.0");
  });

  it("returns tags without a prefix unchanged", () => {
    expect(getVersionFromTag("0.8.0")).toBe("0.8.0");
    expect(getVersionFromTag("1.0.0-beta.1")).toBe("1.0.0-beta.1");
  });

  it("only strips a single leading v", () => {
    expect(getVersionFromTag("vv1.2.3")).toBe("v1.2.3");
    expect(getVersionFromTag("V0.1.0")).toBe("V0.1.0");
  });
});

describe("useLatestRelease", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-06-01T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("fetches the latest release and maps installer assets", async () => {
    const release = createRelease();
    fetchMock.mockResolvedValue(jsonResponse(release));

    const { result } = renderHook(() => useLatestRelease());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith(GITHUB_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
    });
    expect(result.current.error).toBeNull();
    expect(result.current.release?.tag_name).toBe("v0.8.0");
    expect(result.current.downloads.windowsMsi?.name).toBe(
      "Ten10_0.8.0_x64_en-US.msi",
    );
    expect(result.current.downloads.windowsExe?.name).toBe(
      "Ten10_0.8.0_x64-setup.exe",
    );
    expect(result.current.downloads.windowsWithWebView2?.name).toBe(
      "Ten10_0.8.0_x64_en-US-with_webview2.exe",
    );
    expect(result.current.downloads.macOsDmg?.name).toBe(
      "Ten10_0.8.0_aarch64.dmg",
    );
    expect(result.current.downloads.linuxAppImage?.name).toBe(
      "Ten10_0.8.0_amd64.AppImage",
    );

    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? "null");
    expect(cached.release.tag_name).toBe("v0.8.0");
    expect(cached.timestamp).toBe(Date.parse("2026-06-01T12:00:00.000Z"));
  });

  it("classifies webview/offline and dotted extension asset names", async () => {
    const release = createRelease({
      assets: [
        createAsset("installer.webview2.exe"),
        createAsset("bundle.offline.exe"),
        createAsset("Ten10.msi.part"),
        createAsset("Ten10.exe.part"),
        createAsset("Ten10.dmg.part"),
        createAsset("Ten10.AppImage.part"),
        createAsset("notes.txt"),
      ],
    });
    fetchMock.mockResolvedValue(jsonResponse(release));

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.downloads.windowsWithWebView2?.name).toBe(
      "bundle.offline.exe",
    );
    expect(result.current.downloads.windowsMsi?.name).toBe("Ten10.msi.part");
    expect(result.current.downloads.windowsExe?.name).toBe("Ten10.exe.part");
    expect(result.current.downloads.macOsDmg?.name).toBe("Ten10.dmg.part");
    expect(result.current.downloads.linuxAppImage?.name).toBe(
      "Ten10.AppImage.part",
    );
  });

  it("skips signature assets and leaves unmatched types empty", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        createRelease({
          assets: [
            createAsset("Ten10_0.8.0_amd64.AppImage.sig"),
            createAsset("checksums.txt"),
          ],
        }),
      ),
    );

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.downloads).toEqual({});
  });

  it("returns cached release without fetching when the cache is fresh", async () => {
    const release = createRelease({ tag_name: "v0.7.9" });
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        timestamp: Date.parse("2026-06-01T11:50:00.000Z"),
        release,
      }),
    );

    const { result } = renderHook(() =>
      useLatestRelease({ cacheTtlMs: 15 * 60 * 1000 }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.release?.tag_name).toBe("v0.7.9");
    expect(result.current.downloads.windowsMsi?.name).toContain(".msi");
  });

  it("refetches when the cache TTL has expired", async () => {
    const stale = createRelease({ tag_name: "v0.7.0" });
    const fresh = createRelease({ tag_name: "v0.8.1" });
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        timestamp: Date.parse("2026-06-01T11:00:00.000Z"),
        release: stale,
      }),
    );
    fetchMock.mockResolvedValue(jsonResponse(fresh));

    const { result } = renderHook(() =>
      useLatestRelease({ cacheTtlMs: 10 * 60 * 1000 }),
    );

    await waitFor(() => expect(result.current.release?.tag_name).toBe("v0.8.1"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears corrupt cache entries and fetches from the network", async () => {
    sessionStorage.setItem(CACHE_KEY, "{not-json");
    const release = createRelease({ tag_name: "v0.9.0" });
    fetchMock.mockResolvedValue(jsonResponse(release));

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.release?.tag_name).toBe("v0.9.0"));

    expect(sessionStorage.getItem(CACHE_KEY)).toContain("v0.9.0");
  });

  it("still succeeds when sessionStorage writes fail", async () => {
    const release = createRelease({ tag_name: "v1.0.0" });
    fetchMock.mockResolvedValue(jsonResponse(release));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.release?.tag_name).toBe("v1.0.0");
  });

  it("surfaces GitHub API HTTP errors", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ message: "rate limited" }, {
        ok: false,
        status: 403,
        statusText: "Forbidden",
      }),
    );

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.release).toBeNull();
    expect(result.current.error?.message).toBe(
      "GitHub API returned 403: Forbidden",
    );
  });

  it("surfaces offline/network failures", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe("Failed to fetch");
  });

  it("wraps non-Error rejection values", async () => {
    fetchMock.mockRejectedValue("boom");

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error?.message).toBe("Unknown error");
  });

  it("does not fetch when disabled", async () => {
    const { result } = renderHook(() => useLatestRelease({ enabled: false }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.release).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("refetch bypasses a fresh cache after clearing it", async () => {
    const first = createRelease({ tag_name: "v0.8.0" });
    const second = createRelease({ tag_name: "v0.8.2" });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(first))
      .mockResolvedValueOnce(jsonResponse(second));

    const { result } = renderHook(() => useLatestRelease());
    await waitFor(() => expect(result.current.release?.tag_name).toBe("v0.8.0"));

    sessionStorage.removeItem(CACHE_KEY);

    await act(async () => {
      result.current.refetch();
    });

    await waitFor(() => expect(result.current.release?.tag_name).toBe("v0.8.2"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
