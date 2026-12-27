#!/usr/bin/env node

/**
 * Wrapper for Tauri CLI. On Windows, "tauri build" runs the full installer set
 * (EXE + MSI + WebView2 EXE). On other platforms, "tauri build" delegates to the
 * real CLI so macOS/Linux can produce platform bundles without NSIS/WebView2 steps.
 * All other commands delegate to the real tauri CLI.
 */

const { execSync } = require("child_process");
const path = require("path");

const args = process.argv.slice(2);
const isBuild = args[0] === "build";
const isWindows = process.platform === "win32";

if (isBuild && isWindows) {
  require(path.join(__dirname, "tauri-build-all.cjs"));
} else {
  execSync(`npx tauri ${args.join(" ")}`, {
    stdio: "inherit",
    cwd: path.resolve(__dirname, ".."),
  });
}
