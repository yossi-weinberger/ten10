import { readFileSync } from "node:fs";
import { relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { listSourceFiles } from "./list-source-files";

describe("web Tauri import boundary", () => {
  it("keeps Tauri package imports lazy in production source", () => {
    // listSourceFiles skips `.test.` and `.spec.` by default — same production
    // set as the former local collectProductionSources walker.
    const offenders = listSourceFiles("src").flatMap((path) => {
      const source = readFileSync(path, "utf8");
      const sourceFile = ts.createSourceFile(
        path,
        source,
        ts.ScriptTarget.Latest,
        true,
      );
      const hasStaticTauriImport = sourceFile.statements.some(
        (statement) =>
          ts.isImportDeclaration(statement) &&
          ts.isStringLiteral(statement.moduleSpecifier) &&
          statement.moduleSpecifier.text.startsWith("@tauri-apps/"),
      );
      return hasStaticTauriImport ? [relative(".", path)] : [];
    });

    expect(offenders).toEqual([]);
  });
});
