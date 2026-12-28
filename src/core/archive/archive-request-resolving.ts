import type { ArchiveRequest } from './archive-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves one archive source path and reads its filesystem stats. */
export interface ArchiveRequestResolving {
  readonly resolve: (
    ctx: Ro<RunContext>,
    requested: string,
  ) => Promise<ArchiveRequest>;
}
