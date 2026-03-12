import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// In this repo's Windows environment, esbuild's JS wrapper tries to spawn
// `node_modules/esbuild/bin/esbuild` (a shebang script), which fails with EPERM.
// Point esbuild at the platform binary so Vite can bundle `vite.config.ts`.
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

if (process.platform === "win32") {
  const winBin = resolve(root, "node_modules", "@esbuild", "win32-x64", "esbuild.exe");
  if (existsSync(winBin)) {
    process.env.ESBUILD_BINARY_PATH = winBin;
  }
}

const viteCli = resolve(root, "node_modules", "vite", "bin", "vite.js");
const child = spawn(process.execPath, [viteCli, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 1));
