import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';

/** Collects requested tar sources and their directory descendants. */
export interface TarSourceCollecting {
  readonly collect: (
    ctx: Ro<RunContext>,
    requestedPaths: Ro<readonly string[]>,
    createBase: string,
    excludes: ((input: string) => boolean) | undefined,
  ) => Promise<SourceMember[]>;
}
