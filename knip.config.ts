import { defineConfig } from "knip/config";

/**
 * Knip configuration for dead-code analysis.
 *
 * @public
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
  treatConfigHintsAsErrors: true,
  treatTagHintsAsErrors: true,
  includeEntryExports: true,
  includeSubpathExports: true,
  ignoreIssues: {
    "package.json": ["subpaths"],
  },
});
