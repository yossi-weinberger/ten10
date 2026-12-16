import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const HEBREW_RE = /[\u0590-\u05FF]/;
const LABELS_EXPORT_RE =
  /export\s+const\s+(\w*Labels)\s*[:=][\s\S]*?\{([\s\S]*?)\n\};/g;

export type TypesUiCopyIssue = {
  file: string;
  kind: "hebrew_in_types" | "labels_export";
  detail: string;
  message: string;
};

function listTypeScriptFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      listTypeScriptFiles(path, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      out.push(path);
    }
  }
  return out;
}

/**
 * UI copy in `src/types` is a trap: agents copy Hebrew (or English) label maps
 * instead of `t(...)` / locale JSON. Keep types for shapes and style tokens only.
 */
export function findTypesUiCopyIssues(
  source: string,
  filePath: string,
): TypesUiCopyIssue[] {
  const issues: TypesUiCopyIssue[] = [];
  const relativePath = filePath.replaceAll("\\", "/");

  if (HEBREW_RE.test(source)) {
    const line =
      source.split(/\r?\n/).findIndex((entry) => HEBREW_RE.test(entry)) + 1;
    issues.push({
      file: relativePath,
      kind: "hebrew_in_types",
      detail: `line ${line}`,
      message:
        `${relativePath} contains Hebrew UI copy. ` +
        `Put user-facing strings in public/locales and use t(...); ` +
        `src/types is for shapes and style tokens only ` +
        `(see scripts/types-no-ui-copy.ts).`,
    });
  }

  for (const match of source.matchAll(LABELS_EXPORT_RE)) {
    const exportName = match[1];
    const body = match[2] ?? "";
    if (/:\s*["'`]/.test(body)) {
      issues.push({
        file: relativePath,
        kind: "labels_export",
        detail: exportName,
        message:
          `${relativePath} exports "${exportName}" with hardcoded strings. ` +
          `Use locale keys via t(...) instead of *Labels maps in src/types ` +
          `(see scripts/types-no-ui-copy.ts).`,
      });
    }
  }

  return issues;
}

export function auditTypesDirectory(typesRoot = "src/types"): TypesUiCopyIssue[] {
  return listTypeScriptFiles(typesRoot).flatMap((filePath) =>
    findTypesUiCopyIssues(
      readFileSync(filePath, "utf8"),
      relative(".", filePath),
    ),
  );
}
