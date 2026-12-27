import type { FindInput } from './find-input.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds compiled find predicates from raw input. */
export interface FindPatternBuilder {
  readonly build: (input: Ro<FindInput>) => FindPatterns;
}
