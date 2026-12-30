import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Resolved input and compiled predicates for one find call.
 */
export interface Options {
  readonly input: Ro<FindInput>;
  readonly patterns: FindPatterns;
}
