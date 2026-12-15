import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Physical-direction Tailwind classes (ml-, mr-, pl-, pr-, left-, right-,
 * text-left/right, rounded-l/r, border-l/r) break the Hebrew/English mirror.
 * Use the logical class instead; it flips with `dir` on its own:
 *
 *   ml-/mr-  -> ms-/me-        pl-/pr-  -> ps-/pe-
 *   left-/right- -> start-/end-    text-left/right -> text-start/end
 *   rounded-l/r -> rounded-s/e     border-l/r -> border-s/e
 *
 * A class behind `ltr:`/`rtl:` still counts: `ltr:ml-2 rtl:mr-2` is a
 * hand-written `ms-2`, and `ltr:mr-auto rtl:mr-auto` pins one physical side
 * in both languages (the #773 bubble mistake). See
 * .cursor/rules/ui-design/RULE.md and
 * llm-instructions/ui/multi-language-and-responsive-design-guide.md.
 */
const PHYSICAL_UTILITY_RE =
  /^-?(?:(?:ml|mr|pl|pr|left|right|scroll-ml|scroll-mr|scroll-pl|scroll-pr)-[\w[\]./%-]+|text-(?:left|right)|float-(?:left|right)|(?:rounded|border)-(?:l|r|tl|tr|bl|br)(?:-[\w[\]./-]+)?)$/;

const TOKEN_SPLIT_RE = /[\s"'`{},]+/;

export type PhysicalDirectionHit = { line: number; token: string };

/** Physical-direction class tokens in one source file (comment lines skipped). */
export function findPhysicalDirectionClasses(source: string): PhysicalDirectionHit[] {
  const hits: PhysicalDirectionHit[] = [];
  source.split(/\r?\n/).forEach((text, index) => {
    const trimmed = text.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
      return;
    }
    for (const token of text.split(TOKEN_SPLIT_RE)) {
      const utility = token.slice(token.lastIndexOf(":") + 1).replace(/^!/, "");
      if (PHYSICAL_UTILITY_RE.test(utility)) {
        hits.push({ line: index + 1, token });
      }
    }
  });
  return hits;
}

function listSourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      listSourceFiles(path, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      out.push(path.replaceAll("\\", "/"));
    }
  }
  return out;
}

/** Count of physical-direction classes per file under `root` (files with none are omitted). */
export function countPhysicalDirectionClasses(root = "src"): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of listSourceFiles(root).sort()) {
    const count = findPhysicalDirectionClasses(readFileSync(file, "utf8")).length;
    if (count > 0) {
      counts[file] = count;
    }
  }
  return counts;
}

/**
 * Ratchet against the legacy counts: a file may not gain physical classes,
 * and a file that lost some must lower its entry so they can't come back.
 */
export function compareWithLegacy(
  current: Record<string, number>,
  legacy: Record<string, number>,
): string[] {
  const problems: string[] = [];
  for (const [file, count] of Object.entries(current)) {
    const allowed = legacy[file] ?? 0;
    if (count > allowed) {
      const lines = findPhysicalDirectionClasses(readFileSync(file, "utf8"))
        .map((hit) => `${hit.line}:${hit.token}`)
        .join(", ");
      problems.push(
        `${file} has ${count} physical-direction classes (allowed ${allowed}): ${lines}. ` +
          "Use logical classes (ms-/me-, ps-/pe-, start-/end-, text-start/end, rounded-s/e, border-s/e); " +
          "see scripts/physical-direction-classes.ts.",
      );
    }
  }
  for (const [file, allowed] of Object.entries(legacy)) {
    const count = current[file] ?? 0;
    if (count < allowed) {
      problems.push(
        `${file} now has ${count} physical-direction classes; lower its entry in ` +
          `LEGACY_PHYSICAL_DIRECTION_COUNTS (scripts/physical-direction-classes.test.ts) from ${allowed} to ${count}.`,
      );
    }
  }
  return problems;
}
