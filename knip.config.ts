import { defineConfig } from "knip/config";

/**
 * Knip configuration for dead-code analysis.
 */
export default defineConfig({
  entry: [
    "test/**/*.test.ts",
    "scripts/*.mjs",
    "*.config.js",
    "*.config.ts",
  ],
  project: [
    "src/**/*.ts",
    "test/**/*.ts",
    "scripts/**/*.mjs",
    "*.config.js",
    "*.config.ts",
  ],
  ignoreExportsUsedInFile: false,
});
