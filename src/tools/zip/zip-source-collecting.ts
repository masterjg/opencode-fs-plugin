import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/core/archive/source-member.js';

/** Collects requested zip paths and their directory descendants. */
export interface ZipSourceCollecting {
  readonly collect: (
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
  ) => Promise<SourceMember[]>;
}
