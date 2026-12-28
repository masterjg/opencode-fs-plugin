import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Plans and authorizes one extraction destination target. */
export interface ArchiveTargetPlanning {
  readonly plan: (
    ctx: Ro<RunContext>,
    root: string,
    name: string,
    kind: ArchiveEntryKind,
    linkname?: string,
  ) => Promise<ResolvedTarget>;
}
