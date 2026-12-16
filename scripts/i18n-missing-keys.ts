import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Literal t("...") keys must exist in both public/locales/he and
 * public/locales/en. Unit tests mock `t: (key) => key`, so a missing key or
 * a wrong namespace passes every test and shows up as a raw key in the UI
 * (#707 019bd5b38: t("betaTerms.title") under useTranslation(["aiIntake",
 * "navigation"]); #705 04f9dd229: AdminUserPlans keys missing from locales).
 *
 * Namespace resolution, kept simple on purpose:
 * - "ns:key" or t("key", { ns: "ns" }) checks that namespace;
 * - otherwise the namespaces from useTranslation(...) in the same file
 *   (useTranslation() means "common");
 * - a file without useTranslation gets `t` from a caller, so any namespace counts.
 * Dynamic keys (template literals, variables) are skipped.
 */
export const LOCALES = ["he", "en"] as const;

export type LocaleTrees = Record<string, Record<string, unknown>>; // "he/common" -> tree
export type MissingKey = { line: number; key: string; namespaces: string[]; missingIn: string[] };

const PLURAL_SUFFIXES = ["", "_zero", "_one", "_two", "_few", "_many", "_other"];
const USE_TRANSLATION_RE = /useTranslation\(\s*(\[[^\]]*\]|["'][^"']+["'])?\s*[,)]/g;
const T_CALL_RE = /(?<![\w.$])t\(\s*(["'])([^"'\n]+)\1\s*(,[^)\n]*)?/g;
const NS_OPTION_RE = /\bns:\s*["']([^"']+)["']/;

export function loadLocaleTrees(root = "public/locales"): LocaleTrees {
  const trees: LocaleTrees = {};
  for (const locale of LOCALES) {
    for (const file of readdirSync(join(root, locale))) {
      if (file.endsWith(".json")) {
        trees[`${locale}/${file.slice(0, -5)}`] = JSON.parse(readFileSync(join(root, locale, file), "utf8"));
      }
    }
  }
  return trees;
}

function hasKey(tree: Record<string, unknown> | undefined, key: string): boolean {
  if (!tree) return false;
  const parts = key.split(".");
  const last = parts.pop() as string;
  let node: unknown = tree;
  for (const part of parts) {
    if (!node || typeof node !== "object") return false;
    node = (node as Record<string, unknown>)[part];
  }
  if (!node || typeof node !== "object") return false;
  return PLURAL_SUFFIXES.some((suffix) => `${last}${suffix}` in (node as Record<string, unknown>));
}

function declaredNamespaces(source: string): string[] | null {
  const namespaces: string[] = [];
  let found = false;
  for (const match of source.matchAll(USE_TRANSLATION_RE)) {
    found = true;
    const arg = match[1];
    if (!arg) {
      namespaces.push("common");
    } else {
      namespaces.push(...[...arg.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]));
    }
  }
  return found ? [...new Set(namespaces)] : null;
}

export function findMissingKeys(source: string, trees: LocaleTrees): MissingKey[] {
  const allNamespaces = [...new Set(Object.keys(trees).map((name) => name.split("/")[1]))];
  const fileNamespaces = declaredNamespaces(source);
  const missing: MissingKey[] = [];
  source.split(/\r?\n/).forEach((text, index) => {
    const trimmed = text.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
    for (const match of text.matchAll(T_CALL_RE)) {
      let key = match[2];
      let namespaces = fileNamespaces ?? allNamespaces;
      const nsOption = match[3]?.match(NS_OPTION_RE);
      const prefix = key.match(/^([\w-]+):(.+)$/);
      if (prefix && allNamespaces.includes(prefix[1])) {
        namespaces = [prefix[1]];
        key = prefix[2];
      } else if (nsOption) {
        namespaces = [nsOption[1]];
      }
      if (!/^[\w-]+(\.[\w-]+)*$/.test(key)) continue; // prose fallbacks, not keys
      const missingIn = LOCALES.filter(
        (locale) => !namespaces.some((ns) => hasKey(trees[`${locale}/${ns}`], key)),
      );
      if (missingIn.length > 0) {
        missing.push({ line: index + 1, key, namespaces, missingIn: [...missingIn] });
      }
    }
  });
  return missing;
}

function listSourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (entry !== "__fixtures__") listSourceFiles(path, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      out.push(path.replaceAll("\\", "/"));
    }
  }
  return out;
}

/** Missing literal keys per file under `root` (files with none are omitted). */
export function auditMissingKeys(root = "src", localesRoot = "public/locales"): Record<string, MissingKey[]> {
  const trees = loadLocaleTrees(localesRoot);
  const result: Record<string, MissingKey[]> = {};
  for (const file of listSourceFiles(root).sort()) {
    if (!existsSync(file)) continue;
    const missing = findMissingKeys(readFileSync(file, "utf8"), trees);
    if (missing.length > 0) result[file] = missing;
  }
  return result;
}
