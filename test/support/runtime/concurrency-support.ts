import * as os from 'node:os';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const CONCURRENCY_ENV = 'OPENCODE_FS_CONCURRENCY';
const defaultConcurrencyLimit = (): number => Math.max(ONE, os.availableParallelism());
const INVALID_ENV_VALUES: readonly string[] = [
  String(ZERO),
  String(-ONE),
  'abc',
  '1.5',
];
const INVALID_EXPLICIT_VALUES: readonly unknown[] = [
  ZERO,
  -ONE,
  TEN / (ONE + ONE + ONE),
  String(TEN),
  null,
];

/** Shared concurrency test fixtures. */
export const concurrencySupport = {
  concurrencyEnv: CONCURRENCY_ENV,
  defaultConcurrencyLimit,
  invalidEnvValues: INVALID_ENV_VALUES,
  invalidExplicitValues: INVALID_EXPLICIT_VALUES,
};
