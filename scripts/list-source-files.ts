import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export type ListSourceFilesOptions = {
  /** Directory names to skip while walking (e.g. `__fixtures__`). */
  skipDirectories?: readonly string[];
  /** Include `*.test.ts(x)` files. Default: false. */
  includeTests?: boolean;
};

/**
 * Recursively list `.ts` / `.tsx` files under `directory`.
 * Paths use forward slashes so Windows and POSIX audits compare the same.
 *
 * Shared by scripts that walk `src` (i18n keys, physical-direction classes,
 * types UI-copy). Keep walkers here so each script does not grow its own copy
 * (#775 duplicated `listSourceFiles` in two scripts).
 */
export function listSourceFiles(
  directory: string,
  options: ListSourceFilesOptions = {},
  out: string[] = [],
): string[] {
  const skip = new Set(options.skipDirectories ?? []);
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (!skip.has(entry)) listSourceFiles(path, options, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      if (!options.includeTests && entry.includes(".test.")) continue;
      out.push(path.replaceAll("\\", "/"));
    }
  }
  return out;
}

/** Local walker copy: a past #775 mistake that drifted skip/`__fixtures__` rules. */
const LOCAL_WALKER_RE =
  /function\s+(listSourceFiles|listTypeScriptFiles)\s*\(/;

/** Files under `scripts/` that may define the shared walker (or its tests). */
const WALKER_OWN_FILES = new Set([
  "scripts/list-source-files.ts",
  "scripts/list-source-files.test.ts",
]);

export function findLocalSourceFileWalkers(source: string): string[] {
  return [...source.matchAll(new RegExp(LOCAL_WALKER_RE.source, "g"))].map(
    (match) => match[1],
  );
}

/**
 * Script modules that still define their own `.ts`/`.tsx` walker instead of
 * importing `listSourceFiles` from `scripts/list-source-files.ts`.
 */
export function findScriptsWithLocalWalkers(
  scriptsRoot = "scripts",
): string[] {
  const problems: string[] = [];
  for (const file of listSourceFiles(scriptsRoot, {
    skipDirectories: ["ai-eval", "node_modules"],
    includeTests: true,
  })) {
    if (WALKER_OWN_FILES.has(file)) continue;
    const source = readFileSync(file, "utf8");
    const locals = findLocalSourceFileWalkers(source);
    if (locals.length > 0) {
      problems.push(
        `${file} defines local ${locals.join(", ")}(); import listSourceFiles ` +
          `from scripts/list-source-files.ts instead (#775).`,
      );
    }
  }
  return problems;
}
