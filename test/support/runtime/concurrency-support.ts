import * as os from 'node:os';
import { Digits } from '@/core/support/numbers/digits.js';
import { Values } from '@/core/support/numbers/values.js';

const CONCURRENCY_ENV = 'OPENCODE_FS_CONCURRENCY';
const defaultConcurrencyLimit = (): number => Math.max(Digits.one, os.availableParallelism());
const INVALID_ENV_VALUES: readonly string[] = [
  String(Digits.zero),
  String(-Digits.one),
  'abc',
  '1.5',
];
const INVALID_EXPLICIT_VALUES: readonly unknown[] = [
  Digits.zero,
  -Digits.one,
  Values.ten / (Digits.one + Digits.one + Digits.one),
  String(Values.ten),
  null,
];

/** Shared concurrency test fixtures. */
export const concurrencySupport = {
  concurrencyEnv: CONCURRENCY_ENV,
  defaultConcurrencyLimit,
  invalidEnvValues: INVALID_ENV_VALUES,
  invalidExplicitValues: INVALID_EXPLICIT_VALUES,
};
