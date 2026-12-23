/**
 * Browser tab titles by UI language.
 * Source of truth: public/locales/{he,en}/landing.json → meta.title
 * (Hebrew also matches the default index.html <title>.)
 */
export const APP_DOCUMENT_TITLES = {
  he: "Ten10 - ניהול מעשרות חכם",
  en: "Ten10 - Smart Tithe Management | Automatic Tithe Calculation App",
} as const;

export type AppDocumentLanguage = keyof typeof APP_DOCUMENT_TITLES;

/**
 * Resolve the browser tab title for an i18n language code.
 * Unknown or missing languages fall back to Hebrew (app default).
 */
export function resolveDocumentTitle(language: string | undefined | null): string {
  const normalized = (language ?? "").toLowerCase().split("-")[0];
  if (normalized === "en") {
    return APP_DOCUMENT_TITLES.en;
  }
  return APP_DOCUMENT_TITLES.he;
}

/** Apply the language-specific app title to document.title. */
export function syncDocumentTitle(language: string | undefined | null): void {
  document.title = resolveDocumentTitle(language);
}
