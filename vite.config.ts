import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";
import packageJson from "./package.json";
import {
  manifestForShareTarget,
  shareTargetBuildEnabled,
} from "./src/lib/ai/share-target-manifest";
import {
  LANDING_PATH,
  renderLandingHtml,
  type LandingLocale,
} from "./src/lib/seo/landingSnapshot";

/** Rewrites the copied public manifest after the build. Static file stays without share_target. */
function shareTargetManifestPlugin(): Plugin {
  const enabled = shareTargetBuildEnabled(process.env.VITE_AI_SHARE_TARGET);
  return {
    name: "ai-share-target-manifest",
    apply: "build",
    closeBundle() {
      const file = path.resolve("dist/manifest.json");
      const manifest = JSON.parse(readFileSync(file, "utf8")) as {
        share_target?: unknown;
      };
      writeFileSync(
        file,
        `${JSON.stringify(manifestForShareTarget(manifest, enabled), null, 2)}\n`,
      );
    },
  };
}

/** The desktop installer ships dist twice; the promo videos (~20MB) are web only. */
function dropVideosFromDesktopPlugin(): Plugin {
  let outDir = "dist";
  return {
    name: "drop-videos-from-desktop",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      rmSync(path.join(outDir, "videos"), { recursive: true, force: true });
    },
  };
}

/**
 * Writes dist/landing/index.html: index.html plus a static, crawler-readable copy of the public
 * landing page (see src/lib/seo/landingSnapshot.ts). Web builds only; Tauri builds are untouched.
 */
function landingSnapshotPlugin(): Plugin {
  return {
    name: "landing-static-snapshot",
    apply: "build",
    closeBundle() {
      const readLocale = (lang: string) =>
        JSON.parse(
          readFileSync(path.resolve("public/locales", lang, "landing.json"), "utf8")
        ) as LandingLocale;
      const indexHtml = readFileSync(path.resolve("dist/index.html"), "utf8");
      const outDir = path.resolve("dist", LANDING_PATH.slice(1));
      mkdirSync(outDir, { recursive: true });
      writeFileSync(
        path.join(outDir, "index.html"),
        renderLandingHtml(indexHtml, readLocale("he"), readLocale("en"))
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(() => {
  // This is a reliable way to detect if the build is running on Vercel.
  const isVercel = process.env.VERCEL === "1";

  // Detect if this is a Tauri build
  // When Tauri runs the build, it sets TAURI_ENV_PLATFORM
  const isTauriBuild = !!process.env.TAURI_ENV_PLATFORM;

  // Detect if this is a standalone CI build (not within Tauri)
  // We exclude Tauri modules ONLY if it's CI build AND NOT a Tauri build
  const isStandaloneCIBuild = process.env.CI === "true" && !isTauriBuild;

  // For web builds (Vercel), use absolute paths so deep routes work on refresh
  // For Tauri builds, use relative paths for local file loading
  const base = isTauriBuild ? "./" : "/";

  return {
    base,
    define: {
      "import.meta.env.VITE_APP_VERSION": JSON.stringify(packageJson.version),
    },
    plugins: [
      react(),
      isTauriBuild && dropVideosFromDesktopPlugin(),
      // Disable the PWA/SW in Tauri builds to avoid caching issues in the desktop app.
      // We keep the plugin in the array (rather than excluding it) so the
      // `virtual:pwa-register` module still resolves; `disable` turns the SW into
      // a no-op for Tauri while web builds get a real registration.
      VitePWA({
        disable: isTauriBuild,
        registerType: "autoUpdate",
        // Register the SW manually via `virtual:pwa-register` in main.tsx so we can
        // attach an `onRegisterError` handler. Without this, the auto-injected
        // registerSW.js lets a rejected navigator.serviceWorker.register() bubble up
        // as an uncaught error (seen as "Error: Rejected" in error tracking).
        injectRegister: false,
        // Disable SW in development — simpler debugging, no interception overhead.
        devOptions: { enabled: false },
        // IMPORTANT:
        // We intentionally do NOT generate/inject a manifest here.
        // The app's single source of truth is the static `public/manifest.json`
        // referenced from `index.html`. This prevents duplicate <link rel="manifest">
        // tags and avoids confusion about which manifest is deployed.
        manifest: false,
        workbox: {
          // PERFORMANCE OPTIMIZATION: Minimal SW without precaching
          // Why this works:
          // - PWA install prompts only require a registered SW + manifest (since Chrome ~2023)
          // - TWA (Android) uses the web version directly, doesn't need SW caching
          // - Offline support is only needed for Desktop (Tauri), which uses SQLite, not SW
          // - This eliminates ~1.3MB of precache downloads on first visit
          globPatterns: [], // No precached assets
          navigateFallback: null, // No offline HTML fallback; requires network
          // Workbox requires either precaching or runtimeCaching; use NetworkOnly (no cache)
          // to keep a minimal SW while satisfying workbox-build validation.
          runtimeCaching: [
            {
              urlPattern: /.*/i,
              handler: "NetworkOnly",
            },
          ],
          // Ensure new SW takes control immediately on next load (no waiting).
          skipWaiting: true,
          clientsClaim: true,
          // Loaded before the generated worker. It answers only POST /share-target.
          importScripts: ["share-target-sw.js"],
        },
      }),
      shareTargetManifestPlugin(),
      // Static landing snapshot for crawlers; skipped for the desktop (Tauri) build.
      ...(isTauriBuild ? [] : [landingSnapshotPlugin()]),
    ],
    optimizeDeps: {
      exclude: ["lucide-react"],
      // Pre-bundle heavy dependencies to speed up dev mode startup
      include: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "@supabase/supabase-js",
        "@tanstack/react-router",
        "framer-motion",
        "recharts",
        "i18next",
        "react-i18next",
        "zustand",
        "date-fns",
        "react-hook-form",
        "@hookform/resolvers",
        "zod",
        "clsx",
        "tailwind-merge",
        "class-variance-authority",
      ],
    },
    // VITAL: This configuration is crucial for building a hybrid Tauri (Desktop) + Vercel (Web) app.
    // THE PROBLEM:
    // - A 'tauri build' for desktop NEEDS to bundle the '@tauri-apps/' modules to function.
    // - A 'vercel build' for the web WILL FAIL if it tries to resolve '@tauri-apps/' modules,
    //   as they don't exist on the Vercel build servers and are irrelevant for a web-only deployment.
    // - A standalone 'npm run build' in CI (GitHub Actions) will also FAIL for the same reason.
    // THE SOLUTION:
    // We detect the build context:
    // - `VERCEL=1` → Vercel web build
    // - `CI=true` AND no `TAURI_ENV_PLATFORM` → Standalone CI build (before tauri-action)
    // - `TAURI_ENV_PLATFORM` is set → Tauri build (include modules even if CI=true)
    //
    // Exclude Tauri modules ONLY in web-only builds (Vercel or standalone CI).
    // Include them in ALL Tauri builds (local or CI doesn't matter).
    // Module workers (needed for import parseFile worker — IIFE cannot code-split).
    worker: {
      format: "es" as const,
    },
    build: {
      // Silence Rollup's large chunk warning (does not change output, only logging)
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        // Exclude Tauri modules only in pure web builds
        external: isVercel || isStandaloneCIBuild ? [/^@tauri-apps\//] : [],
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    test: {
      include: ["src/**/*.test.ts"],
    },
    server: {
      allowedHosts: [".ngrok-free.app", ".ngrok.io", ".ngrok.app"],
    },
    preview: {
      allowedHosts: [".ngrok-free.app", ".ngrok.io", ".ngrok.app"],
    },
  };
});
