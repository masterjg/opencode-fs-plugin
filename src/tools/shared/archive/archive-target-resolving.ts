import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';

/** Resolves and validates one archive extraction destination. */
export interface ArchiveTargetResolving {
  readonly resolve: (
    sandbox: Ro<Sandbox>,
    root: string,
    destination: string,
    kind: ArchiveEntryKind,
  ) => Promise<ResolvedTarget>;
}
