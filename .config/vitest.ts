import { defineConfig } from "vitest/config";

/**
 * Vitest configuration for the unit, e2e and coverage runs.
 *
 * @public
 */
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: [
        "text",
        "html",
        "json",
      ],
      reportsDirectory: "tmp/coverage",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.d.ts"],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
