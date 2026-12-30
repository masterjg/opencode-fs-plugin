import * as os from 'node:os';

const CONCURRENCY_ENV = 'OPENCODE_FS_CONCURRENCY';

const MINIMUM_CONCURRENCY = 1;

const NEGATIVE_CONCURRENCY = -1;

const NO_CONCURRENCY = 0;

const DECIMAL_CONCURRENCY = 10;

const FRACTIONAL_DENOMINATOR = 3;

const FRACTIONAL_CONCURRENCY = DECIMAL_CONCURRENCY / FRACTIONAL_DENOMINATOR;

/**
 * Handles the default concurrency limit operation.
 *
 * @returns The resulting value.
 */
const defaultConcurrencyLimit = (): number => Math.max(MINIMUM_CONCURRENCY, os.availableParallelism());

const INVALID_ENV_VALUES: readonly string[] = [
  String(NO_CONCURRENCY),
  String(NEGATIVE_CONCURRENCY),
  'abc',
  '1.5',
];

const INVALID_EXPLICIT_VALUES: readonly unknown[] = [
  NO_CONCURRENCY,
  NEGATIVE_CONCURRENCY,
  FRACTIONAL_CONCURRENCY,
  String(DECIMAL_CONCURRENCY),
  null,
];

/**
 * Shared concurrency test fixtures.
 */
export const concurrencySupport = {
  concurrencyEnv: CONCURRENCY_ENV,
  defaultConcurrencyLimit,
  invalidEnvValues: INVALID_ENV_VALUES,
  invalidExplicitValues: INVALID_EXPLICIT_VALUES,
};
