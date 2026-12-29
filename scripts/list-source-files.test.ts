import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  findLocalSourceFileWalkers,
  findScriptsWithLocalWalkers,
  listSourceFiles,
} from "./list-source-files";

const FIXTURE_ROOT = join("scripts", "__list-source-files-fixture__");

afterEach(() => {
  rmSync(FIXTURE_ROOT, { recursive: true, force: true });
});

describe("listSourceFiles", () => {
  it("lists .ts/.tsx files, skips tests by default, and honors skipDirectories", () => {
    mkdirSync(join(FIXTURE_ROOT, "nested"), { recursive: true });
    mkdirSync(join(FIXTURE_ROOT, "__fixtures__"), { recursive: true });
    writeFileSync(join(FIXTURE_ROOT, "a.ts"), "");
    writeFileSync(join(FIXTURE_ROOT, "b.tsx"), "");
    writeFileSync(join(FIXTURE_ROOT, "a.test.ts"), "");
    writeFileSync(join(FIXTURE_ROOT, "nested", "c.ts"), "");
    writeFileSync(join(FIXTURE_ROOT, "__fixtures__", "hidden.ts"), "");

    const files = listSourceFiles(FIXTURE_ROOT, {
      skipDirectories: ["__fixtures__"],
    }).sort();

    expect(files).toEqual(
      [
        join(FIXTURE_ROOT, "a.ts").replaceAll("\\", "/"),
        join(FIXTURE_ROOT, "b.tsx").replaceAll("\\", "/"),
        join(FIXTURE_ROOT, "nested", "c.ts").replaceAll("\\", "/"),
      ].sort(),
    );
  });

  it("script walkers import the shared helper (no local listSourceFiles copy)", () => {
    const problems = findScriptsWithLocalWalkers();
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("fails on the duplicated listSourceFiles from #775 (before the shared helper)", () => {
    // Historical shape from scripts/i18n-missing-keys.ts and
    // scripts/physical-direction-classes.ts on main before this extract.
    const pastMistake = `
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function listSourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      listSourceFiles(path, out);
    } else if (/\\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      out.push(path.replaceAll("\\\\", "/"));
    }
  }
  return out;
}
`;
    expect(findLocalSourceFileWalkers(pastMistake)).toEqual(["listSourceFiles"]);
  });

  it("fails on the renamed findTsxFiles walker that bypassed the #802 name guard", () => {
    // Historical shape from scripts/ai-primitives-rtl.test.ts on main after #802.
    const pastMistake = `
function findTsxFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      result.push(...findTsxFiles(full));
    } else if (entry.endsWith(".tsx") && !entry.includes(".test.")) {
      result.push(full);
    }
  }
  return result;
}
`;
    expect(findLocalSourceFileWalkers(pastMistake)).toEqual(["findTsxFiles"]);
  });

  it("fails on the renamed collectProductionSources walker that bypassed the #802 name guard", () => {
    // Historical shape from scripts/tauri-web-boundary.test.ts on main after #802.
    const pastMistake = `
function collectProductionSources(
  directory: string,
  sources: string[] = [],
): string[] {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      collectProductionSources(path, sources);
    } else if (
      /\\.(ts|tsx)$/.test(entry) &&
      !entry.includes(".test.") &&
      !entry.includes(".spec.")
    ) {
      sources.push(path);
    }
  }
  return sources;
}
`;
    expect(findLocalSourceFileWalkers(pastMistake)).toEqual([
      "collectProductionSources",
    ]);
  });

  it("fails on an unknown-named walker matched by shape alone", () => {
    // Renamed copy that avoids every alias in LOCAL_WALKER_NAME_RE.
    const pastMistake = `
function walkAppSources(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      result.push(...walkAppSources(full));
    } else if (entry.endsWith(".ts") && !entry.includes(".test.")) {
      result.push(full);
    }
  }
  return result;
}
`;
    expect(findLocalSourceFileWalkers(pastMistake)).toEqual(["walkAppSources"]);
  });

  it("fails on a const-arrow walker with /\\.tsx?$/ extension check", () => {
    const pastMistake = `
const gatherTsx = (directory: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      gatherTsx(path, out);
    } else if (/\\.tsx?$/.test(entry)) {
      out.push(path);
    }
  }
  return out;
};
`;
    expect(findLocalSourceFileWalkers(pastMistake)).toEqual(["gatherTsx"]);
  });

  it("does not flag unrelated readdirSync helpers (json locale walker)", () => {
    const localeWalker = `
export function listLocaleJsonFiles(localeDir: string): string[] {
  return readdirSync(localeDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => join(localeDir, name));
}
`;
    expect(findLocalSourceFileWalkers(localeWalker)).toEqual([]);
  });

  it("skips .spec. files when includeTests is false (collectProductionSources parity)", () => {
    mkdirSync(FIXTURE_ROOT, { recursive: true });
    writeFileSync(join(FIXTURE_ROOT, "prod.ts"), "");
    writeFileSync(join(FIXTURE_ROOT, "prod.spec.ts"), "");
    writeFileSync(join(FIXTURE_ROOT, "prod.test.ts"), "");
    expect(listSourceFiles(FIXTURE_ROOT)).toEqual([
      join(FIXTURE_ROOT, "prod.ts").replaceAll("\\", "/"),
    ]);
    expect(
      listSourceFiles(FIXTURE_ROOT, { includeTests: true }).sort(),
    ).toEqual(
      [
        join(FIXTURE_ROOT, "prod.spec.ts").replaceAll("\\", "/"),
        join(FIXTURE_ROOT, "prod.test.ts").replaceAll("\\", "/"),
        join(FIXTURE_ROOT, "prod.ts").replaceAll("\\", "/"),
      ].sort(),
    );
  });
});
