import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const TEST_TIMEOUT_MS = 30_000;

const FULL_COVERAGE = 100;

const SRC_DIR: string = fileURLToPath(new URL('../src', import.meta.url));

const SUPPORT_DIR: string = fileURLToPath(new URL('../test/support', import.meta.url));

/**
 * Vitest configuration for the unit, e2e and coverage runs. `@public`.
 */
const vitest = defineConfig({
  resolve: {
    alias: [
      {
        find: '@/',
        replacement: `${SRC_DIR}/`,
      },
      {
        find: '@support/',
        replacement: `${SUPPORT_DIR}/`,
      },
    ],
  },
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

export default vitest;
