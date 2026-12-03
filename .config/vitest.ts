import { defineConfig } from "vitest/config";

/**
 * Vitest configuration for the unit, e2e and coverage runs.
 *
 * @public
 */
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["test/setup-runtime.ts"],
    testTimeout: 30_000,
    env: { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    coverage: {
      reporter: "text",
      reportsDirectory: "tmp/coverage",
      include: ["src/**/*.ts"],
      skipFull: true,
      thresholds: { 100: true },
    },
    sequence: {
      concurrent: true,
      shuffle: true,
    },
  },
});
