import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PLURAL_SUFFIXES = ["one", "two", "few", "many", "other"] as const;
type PluralSuffix = (typeof PLURAL_SUFFIXES)[number];

const PLURAL_SUFFIX_RE = new RegExp(
  `_(${PLURAL_SUFFIXES.join("|")})$`,
);

export type LocaleTree = { [key: string]: string | LocaleTree };

export type PluralIssue = {
  file: string;
  base: string;
  kind: "missing_he_two" | "missing_en_one" | "missing_en_other" | "en_bare_key";
  message: string;
};

function flatten(
  tree: LocaleTree,
  prefix = "",
  out: Map<string, string> = new Map(),
): Map<string, string> {
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flatten(value, path, out);
    } else if (typeof value === "string") {
      out.set(path, value);
    }
  }
  return out;
}

function pluralBases(keys: Iterable<string>): Set<string> {
  const bases = new Set<string>();
  for (const key of keys) {
    const match = PLURAL_SUFFIX_RE.exec(key);
    if (match) {
      bases.add(key.slice(0, -match[0].length));
    }
  }
  return bases;
}

function hasSuffix(keys: Set<string>, base: string, suffix: PluralSuffix): boolean {
  return keys.has(`${base}_${suffix}`);
}

/**
 * Hebrew CLDR uses the dual for count=2. Every Hebrew plural family that has
 * `_one` or `_other` must also define `_two`, or i18next shows a raw key.
 *
 * When Hebrew pluralizes a base, English must use `_one`/`_other` too — not a
 * bare non-plural key left behind from a partial migration.
 */
export function findPluralFormIssues(args: {
  heFile: string;
  enFile: string;
  heTree: LocaleTree;
  enTree: LocaleTree;
}): PluralIssue[] {
  const heKeys = new Set(flatten(args.heTree).keys());
  const enKeys = new Set(flatten(args.enTree).keys());
  const issues: PluralIssue[] = [];

  for (const base of pluralBases(heKeys)) {
    const heHasFamily =
      hasSuffix(heKeys, base, "one") || hasSuffix(heKeys, base, "other");
    if (!heHasFamily) {
      continue;
    }

    if (!hasSuffix(heKeys, base, "two")) {
      issues.push({
        file: args.heFile,
        base,
        kind: "missing_he_two",
        message:
          `Hebrew plural key "${base}" is missing _two. ` +
          `Hebrew uses the dual for count=2; add "${base}_two" in ${args.heFile} ` +
          `(see scripts/hebrew-plural-forms.ts).`,
      });
    }

    if (enKeys.has(base)) {
      issues.push({
        file: args.enFile,
        base,
        kind: "en_bare_key",
        message:
          `English still has bare key "${base}" while Hebrew pluralizes it. ` +
          `Replace it with "${base}_one" / "${base}_other" in ${args.enFile} ` +
          `(see scripts/hebrew-plural-forms.ts).`,
      });
    }

    if (!hasSuffix(enKeys, base, "one")) {
      issues.push({
        file: args.enFile,
        base,
        kind: "missing_en_one",
        message:
          `English plural key "${base}" is missing _one. ` +
          `Add "${base}_one" in ${args.enFile} to match Hebrew plurals ` +
          `(see scripts/hebrew-plural-forms.ts).`,
      });
    }

    if (!hasSuffix(enKeys, base, "other")) {
      issues.push({
        file: args.enFile,
        base,
        kind: "missing_en_other",
        message:
          `English plural key "${base}" is missing _other. ` +
          `Add "${base}_other" in ${args.enFile} to match Hebrew plurals ` +
          `(see scripts/hebrew-plural-forms.ts).`,
      });
    }
  }

  return issues.sort((left, right) =>
    `${left.file}|${left.base}|${left.kind}`.localeCompare(
      `${right.file}|${right.base}|${right.kind}`,
    ),
  );
}

export function listLocaleJsonFiles(localeDir: string): string[] {
  return readdirSync(localeDir)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

export function auditLocalePair(
  localesRoot: string,
  fileName: string,
): PluralIssue[] {
  const heFile = join(localesRoot, "he", fileName);
  const enFile = join(localesRoot, "en", fileName);
  const heTree = JSON.parse(readFileSync(heFile, "utf8")) as LocaleTree;
  const enTree = JSON.parse(readFileSync(enFile, "utf8")) as LocaleTree;
  return findPluralFormIssues({ heFile, enFile, heTree, enTree });
}
