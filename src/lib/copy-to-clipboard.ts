/**
 * Copy `text` to the system clipboard.
 * Desktop uses the native Tauri `copy_to_clipboard` command; web uses
 * `navigator.clipboard.writeText`. Resolves only after a confirmed copy
 * and rejects on failure. Callers must not log `text`.
 *
 * Tauri is detected synchronously via `window.__TAURI_INTERNALS__`, the same
 * check used by `platformManager` and `PlatformContext`. This does not wait
 * for `getPlatform()` to leave `"loading"`.
 */
function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    !!(window as unknown as { __TAURI_INTERNALS__?: unknown })
      .__TAURI_INTERNALS__
  );
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("copy_to_clipboard", { text });
    return;
  }

  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard API is unavailable");
  }

  await navigator.clipboard.writeText(text);
}
