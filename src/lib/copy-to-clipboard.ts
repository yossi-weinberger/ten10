import { getPlatform } from "@/lib/platformManager";

/**
 * Copy `text` to the system clipboard.
 * Desktop uses the native Tauri `copy_to_clipboard` command; web uses
 * `navigator.clipboard.writeText`. Resolves only after a confirmed copy
 * and rejects on failure. Callers must not log `text`.
 */
export async function copyTextToClipboard(text: string): Promise<void> {
  if (getPlatform() === "desktop") {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("copy_to_clipboard", { text });
    return;
  }

  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard API is unavailable");
  }

  await navigator.clipboard.writeText(text);
}
