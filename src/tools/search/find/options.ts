import type { Input as FindInput } from './input.js';
import type { Patterns as FindPatterns } from './patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Resolved input and compiled predicates for one find call. */
export interface Options {
  readonly input: Ro<FindInput>;
  readonly patterns: FindPatterns;
}
