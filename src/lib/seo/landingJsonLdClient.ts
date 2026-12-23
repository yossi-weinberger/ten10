/**
 * Landing-page JSON-LD (and related head cleanup) for the browser.
 *
 * Produces the exact text of the <script type="application/ld+json"> that the build-time snapshot
 * writes into dist/landing/index.html (same builder, same escaping), and keeps exactly one such
 * script in the document while the landing page is mounted. Companion helpers also keep the
 * snapshot's /landing canonical present while Landing is mounted and remove it on leave, so
 * client-side navigations away from /landing do not leave it behind for other routes.
 */
import {
  buildLandingJsonLd,
  LANDING_PATH,
  readLandingJsonLdSource,
  serializeJsonLd,
  SITE_URL,
} from "./landingSnapshot";
import { landingJsonLdHe, landingJsonLdEn } from "./landingJsonLdData";

const LD_JSON_SELECTOR = 'script[type="application/ld+json"]';
const CANONICAL_SELECTOR = 'link[rel="canonical"]';

/** Absolute canonical href written into the /landing static snapshot. */
export const LANDING_CANONICAL_HREF = `${SITE_URL}${LANDING_PATH}`;

/** Serialized landing JSON-LD, byte-identical to the snapshot's script content. */
export function landingJsonLdText(): string {
  return serializeJsonLd(
    buildLandingJsonLd(
      readLandingJsonLdSource(landingJsonLdHe),
      readLandingJsonLdSource(landingJsonLdEn)
    )
  );
}

/**
 * True when `href` is the /landing canonical (absolute snapshot URL, or a same-origin path
 * that resolves to /landing). Unrelated absolute URLs and other paths are not matched.
 */
export function isLandingCanonicalHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed, SITE_URL);
    if (url.origin !== new URL(SITE_URL).origin) return false;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return path === LANDING_PATH;
  } catch {
    return false;
  }
}

/**
 * Removes only `link[rel="canonical"]` elements that point at /landing. Leaves any other
 * canonical (e.g. one set by another route) untouched. Safe to call when none are present.
 */
export function removeLandingCanonical(doc: Document): void {
  for (const link of Array.from(
    doc.querySelectorAll<HTMLLinkElement>(CANONICAL_SELECTOR)
  )) {
    const href = link.getAttribute("href");
    if (href !== null && isLandingCanonicalHref(href)) {
      link.remove();
    }
  }
}

/**
 * Ensures the exact snapshot `/landing` canonical is in the document while Landing is mounted.
 * Reuses an existing landing-owned `link[rel="canonical"]` (the static snapshot's, or one left
 * by an earlier mount) and only rewrites its href if it differs. Creates the link when missing,
 * e.g. after client-side navigation back to `/landing`. Leaves unrelated canonicals untouched.
 * Returns a cleanup that removes only the landing-owned canonical.
 */
export function applyLandingCanonical(doc: Document): () => void {
  const landingLinks = Array.from(
    doc.querySelectorAll<HTMLLinkElement>(CANONICAL_SELECTOR)
  ).filter((link) => {
    const href = link.getAttribute("href");
    return href !== null && isLandingCanonicalHref(href);
  });
  let link = landingLinks[0];
  for (const extra of landingLinks.slice(1)) {
    extra.remove();
  }
  if (!link) {
    link = doc.createElement("link");
    link.setAttribute("rel", "canonical");
    doc.head.appendChild(link);
  }
  if (link.getAttribute("href") !== LANDING_CANONICAL_HREF) {
    link.setAttribute("href", LANDING_CANONICAL_HREF);
  }
  return () => {
    removeLandingCanonical(doc);
  };
}

/**
 * Ensures exactly one ld+json script holding the landing graph. An existing script (the snapshot's,
 * or one left by an earlier mount) is reused and only rewritten if its content differs.
 * Returns a cleanup that removes the script, so other routes don't inherit the landing schema.
 */
export function applyLandingJsonLd(
  doc: Document,
  text: string = landingJsonLdText()
): () => void {
  const existing = Array.from(
    doc.querySelectorAll<HTMLScriptElement>(LD_JSON_SELECTOR)
  );
  let script = existing[0];
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
  if (!script) {
    script = doc.createElement("script");
    script.type = "application/ld+json";
    doc.head.appendChild(script);
  }
  if (script.textContent !== text) {
    script.textContent = text;
  }
  const owned = script;
  return () => {
    owned.remove();
  };
}
