import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipMember } from '@/core/archive/zip/zip-member.js';

/** Collects requested zip paths and their directory descendants. */
export interface ZipSourceCollecting {
  readonly collect: (
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
  ) => Promise<ZipMember[]>;
}
