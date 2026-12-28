import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { Stats } from 'node:fs';

/** Evaluates find expressions that need filesystem or owner metadata. */
export interface FindExpressionEvaluating {
  readonly isEmpty: (
    sandbox: Ro<Sandbox>,
    full: string,
    stats: Ro<Stats>,
  ) => Promise<boolean>;
  readonly ownerMatches: (stats: Ro<Stats>, patterns: Ro<FindPatterns>) => boolean;
}
