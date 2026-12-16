/**
 * Landing-page JSON-LD for the browser.
 *
 * Produces the exact text of the <script type="application/ld+json"> that the build-time snapshot
 * writes into dist/landing/index.html (same builder, same escaping), and keeps exactly one such
 * script in the document while the landing page is mounted.
 */
import {
  buildLandingJsonLd,
  readLandingJsonLdSource,
  serializeJsonLd,
} from "./landingSnapshot";
import { landingJsonLdHe, landingJsonLdEn } from "./landingJsonLdData";

const LD_JSON_SELECTOR = 'script[type="application/ld+json"]';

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
