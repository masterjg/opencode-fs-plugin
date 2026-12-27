import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipOverwriteOptions } from './zip-overwrite-options.js';

/** Decides whether an extraction destination should be skipped or rejected. */
export interface ZipEntryOverwritePolicy {
  readonly shouldSkip: (
    ctx: Ro<RunContext>,
    input: Ro<ZipOverwriteOptions>,
    full: string,
    plannedPaths: Ro<Set<string>>,
  ) => Promise<boolean>;
}
