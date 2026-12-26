import * as os from 'node:os';
import { ONE } from '@/core/support/numbers/one.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Environment variable overriding plugin concurrency. */
export const CONCURRENCY_ENV = 'OPENCODE_FS_CONCURRENCY';

/** Hardware-derived default concurrency expected by tests. */
export const defaultConcurrencyLimit = (): number => Math.max(ONE, os.availableParallelism());

/** Invalid environment concurrency strings that must fall back to auto. */
export const INVALID_ENV_VALUES: readonly string[] = [
  String(ZERO),
  String(-ONE),
  'abc',
  '1.5',
];

/** Invalid explicit concurrency values that must be rejected. */
export const INVALID_EXPLICIT_VALUES: readonly unknown[] = [
  ZERO,
  -ONE,
  TEN / (ONE + ONE + ONE),
  String(TEN),
  null,
];
