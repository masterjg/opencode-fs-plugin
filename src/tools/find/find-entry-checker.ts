import type { FindOptions } from './find-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/** Decides whether one filesystem entry satisfies all find predicates. */
export interface FindEntryChecker {
  readonly matches: (
    ctx: Ro<RunContext>,
    full: string,
    stats: Ro<Stats>,
    options: Ro<FindOptions>,
  ) => Promise<boolean>;
}
