import type { FindInput } from './find-input.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Resolved input and compiled predicates for one find call. */
export interface FindOptions {
  readonly input: Ro<FindInput>;
  readonly patterns: FindPatterns;
}
