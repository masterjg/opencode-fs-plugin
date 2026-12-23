import { defineConfig } from 'vitest/config';

const TEST_TIMEOUT_MS = 30_000;
const FULL_COVERAGE = 100;

/**
 * Vitest configuration for the unit, e2e and coverage runs.
 *
 * @public
 */
export default defineConfig({
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      reporter: 'text',
      reportsDirectory: 'tmp/coverage',
      skipFull: true,
      thresholds: { [FULL_COVERAGE]: true },
    },
    include: ['test/**/*.test.ts'],
    pool: 'vmForks',
    sequence: {
      concurrent: true,
      shuffle: true,
    },
    setupFiles: ['test/setup-runtime.ts'],
    testTimeout: TEST_TIMEOUT_MS,
  },
});
