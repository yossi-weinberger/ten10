import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export type ListSourceFilesOptions = {
  /** Directory names to skip while walking (e.g. `__fixtures__`). */
  skipDirectories?: readonly string[];
  /** Include `*.test.ts(x)` / `*.spec.ts(x)` files. Default: false. */
  includeTests?: boolean;
};

/**
 * Recursively list `.ts` / `.tsx` files under `directory`.
 * Paths use forward slashes so Windows and POSIX audits compare the same.
 *
 * Shared by scripts that walk `src` (i18n keys, physical-direction classes,
 * types UI-copy). Keep walkers here so each script does not grow its own copy
 * (#775 duplicated `listSourceFiles` in two scripts).
 *
 * When `includeTests` is false (default), skips both `.test.` and `.spec.`
 * basenames — matching the former `collectProductionSources` exclusion.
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
      if (
        !options.includeTests &&
        (entry.includes(".test.") || entry.includes(".spec."))
      ) {
        continue;
      }
      out.push(path.replaceAll("\\", "/"));
    }
  }
  return out;
}

/**
 * Local `.ts`/`.tsx` walker copies. Named aliases cover the #775 originals and
 * the #802 bypasses that renamed the function (`findTsxFiles`,
 * `collectProductionSources`) so the old identifier-only guard missed them.
 */
const LOCAL_WALKER_NAME_RE =
  /function\s+(listSourceFiles|listTypeScriptFiles|findTsxFiles|collectProductionSources)\s*\(/;

/**
 * Shape of a recursive readdirSync walker that selects `.ts`/`.tsx` files.
 * Covers `function name()` and `const name = () =>` forms, plus common
 * extension checks (`endsWith(".ts"|".tsx")`, `/\.(ts|tsx)$/`, `/\.tsx?$/`).
 * Catches a future rename that avoids the alias list without flagging
 * unrelated helpers (json locale walkers, single-directory reads, etc.).
 */
const LOCAL_WALKER_SHAPE_RE =
  /(?:function\s+(\w+)\s*\([^)]*\)(?:\s*:\s*[^{]+)?\s*\{|const\s+(\w+)\s*=\s*\([^)]*\)\s*(?::\s*[^={\n]+)?\s*=>\s*\{)[\s\S]{0,600}?readdirSync[\s\S]{0,600}?(?:endsWith\(\s*["']\.tsx?["']\s*\)|\/\\.\(ts\|tsx\)\$\/|\/\\.tsx\?\$\/)/g;

/** Files under `scripts/` that may define the shared walker (or its tests). */
const WALKER_OWN_FILES = new Set([
  "scripts/list-source-files.ts",
  "scripts/list-source-files.test.ts",
]);

export function findLocalSourceFileWalkers(source: string): string[] {
  const found = new Set<string>();
  for (const match of source.matchAll(
    new RegExp(LOCAL_WALKER_NAME_RE.source, "g"),
  )) {
    found.add(match[1]);
  }
  for (const match of source.matchAll(
    new RegExp(LOCAL_WALKER_SHAPE_RE.source, "g"),
  )) {
    const name = match[1] ?? match[2];
    // The shared helper itself matches the shape; callers exclude own files.
    if (!name || name === "listSourceFiles") continue;
    found.add(name);
  }
  return [...found];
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
