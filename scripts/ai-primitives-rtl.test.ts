import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listSourceFiles } from "./list-source-files";

const PORTED = ["message", "bubble", "attachment", "message-scroller", "input-group", "empty", "spinner", "item", "shimmer"];
const FORBIDDEN = /(?<![\w:-])(?:ml|mr|pl|pr|left|right)-[\w[\]./-]+|text-(?:left|right)\b|oklch\(|color-mix\(|wrap-break-word|inset-s-|ring-3\b/;

/** Same file set as the former local `findTsxFiles` (tsx only, no tests). */
function listProductionTsxFiles(directory: string): string[] {
  return listSourceFiles(directory).filter((path) => path.endsWith(".tsx"));
}

const AI_INTAKE_FILES = listProductionTsxFiles("src/components/ai-intake");
const AI_ADMIN_FILES = listProductionTsxFiles("src/components/admin").filter((file) =>
  file.includes("Ai"),
);

describe("ported AI primitives", () => {
  it.each(PORTED)("%s has no physical-direction or Tailwind 4 classes", (name) => {
    const lines = readFileSync(`src/components/ui/${name}.tsx`, "utf8")
      .split("\n")
      .filter((line) => !line.includes("rtl:") && !line.includes("ltr:"));
    expect(lines.filter((line) => FORBIDDEN.test(line))).toEqual([]);
  });
});

describe("AI intake and admin UI components logical direction", () => {
  it.each([...AI_INTAKE_FILES, ...AI_ADMIN_FILES])("%s adheres to logical RTL/LTR Tailwind classes", (filePath) => {
    const lines = readFileSync(filePath, "utf8")
      .split("\n")
      .filter((line) => !line.includes("rtl:") && !line.includes("ltr:"));
    expect(lines.filter((line) => FORBIDDEN.test(line))).toEqual([]);
  });
});
