import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { OG_IMAGE_URL } from "../src/lib/seo/landingSnapshot";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readText = (relative: string) => readFileSync(resolve(repoRoot, relative), "utf8");
const countOf = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;
const OG = "https://ten10-app.com/og-image.png";

/** Runs a real vite build (the plugins write to dist/, so the output dir stays the default). */
function buildDist(tauri: boolean) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (tauri) env.TAURI_ENV_PLATFORM = "linux";
  else delete env.TAURI_ENV_PLATFORM;
  execFileSync(resolve(repoRoot, "node_modules/.bin/vite"), ["build"], {
    cwd: repoRoot,
    env,
    stdio: "ignore",
  });
}

function expectShareImage(html: string) {
  expect(OG_IMAGE_URL).toBe(OG);
  expect(html).toContain(`<meta property="og:image" content="${OG}" />`);
  expect(html).toContain(`<meta property="twitter:image" content="${OG}" />`);
  expect(html).toContain('<meta property="og:image:type" content="image/png" />');
  expect(html).toContain('<meta property="og:image:width" content="1200" />');
  expect(html).toContain('<meta property="og:image:height" content="630" />');
  expect(html).toContain('<meta property="twitter:card" content="summary_large_image" />');
  expect(html).not.toMatch(/(?:og|twitter):image" content="\//);
}

describe("share image in the web build", () => {
  const dist = resolve(repoRoot, "dist");
  let shell = "";
  let landing = "";

  it(
    "builds",
    () => {
      buildDist(false);
      shell = readFileSync(resolve(dist, "index.html"), "utf8");
      landing = readFileSync(resolve(dist, "landing/index.html"), "utf8");
    },
    120_000
  );

  it("dist/index.html (/ and every fallback route) keeps the plain shell", () => {
    expectShareImage(shell);
    expect(shell).not.toContain('rel="canonical"');
    expect(countOf(shell, /<h1[\s>]/g)).toBe(0);
    expect(shell).not.toContain("application/ld+json");
    expect(shell).not.toContain("data-static-snapshot");
    expect(existsSync(resolve(dist, "app-shell.html"))).toBe(false);
  });

  it("dist/landing/index.html has 1 h1, the absolute share image and canonical /landing", () => {
    expectShareImage(landing);
    expect(countOf(landing, /<h1[\s>]/g)).toBe(1);
    expect(landing).toContain('<link rel="canonical" href="https://ten10-app.com/landing" />');
  });

  it("the landing snapshot reuses the shell's share tags unchanged", () => {
    const shareTags = (html: string) =>
      html.match(/<meta property="(?:og|twitter):image[^"]*"[^>]*>/g);
    expect(shareTags(landing)).toEqual(shareTags(shell));
  });

  it(
    "a Tauri-mode build writes no landing snapshot and no app shell",
    () => {
      try {
        buildDist(true);
        expect(existsSync(resolve(dist, "landing/index.html"))).toBe(false);
        expect(existsSync(resolve(dist, "app-shell.html"))).toBe(false);
        const html = readFileSync(resolve(dist, "index.html"), "utf8");
        expect(html).not.toContain("data-static-snapshot");
      } finally {
        // Leave dist/ as a web build, in case something else reads it.
        buildDist(false);
      }
    },
    180_000
  );
});

describe("share preview image and routing", () => {
  it("public/og-image.png is a 1200x630 PNG", () => {
    const png = readFileSync(resolve(repoRoot, "public/og-image.png"));
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it("vercel.json is unchanged from the #768 base: app routes fall back to /", () => {
    const vercel = readText("vercel.json");
    const { rewrites } = JSON.parse(vercel) as {
      rewrites: { source: string; destination: string }[];
    };
    expect(rewrites.at(-1)).toEqual({ source: "/(.*)", destination: "/" });
    expect(vercel).not.toContain("app-shell");
  });
});
